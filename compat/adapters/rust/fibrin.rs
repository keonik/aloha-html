use crate::interface::{create_element, ElementFlags, NodeOrText, QuirksMode, TreeSink};
use crate::tendril::StrTendril;
use crate::{ns, Attribute, LocalName, Prefix, QualName};

#[link(name = "fibrin")]
extern "C" {
    fn fb_parse(p: *const u8, n: usize, flags: u32) -> u64;
    fn fb_parse_fragment(p: *const u8, n: usize, c: *const u8, cn: usize, flags: u32) -> u64;
    fn fb_len(h: u64) -> u64;
    fn fb_take(h: u64, out: *mut u8, n: usize) -> u32;
}

fn take(handle: u64) -> Vec<u8> {
    assert!(handle != 0, "libfibrin refused the call");
    unsafe {
        let mut out = vec![0; fb_len(handle) as usize];
        assert_eq!(fb_take(handle, out.as_mut_ptr(), out.len()), 0);
        out
    }
}

struct Reader<'a>(&'a [u8]);

impl<'a> Reader<'a> {
    fn u8(&mut self) -> u8 {
        let v = self.0[0];
        self.0 = &self.0[1..];
        v
    }
    fn u32(&mut self) -> u32 {
        let v = u32::from_le_bytes(self.0[..4].try_into().unwrap());
        self.0 = &self.0[4..];
        v
    }
    fn str(&mut self) -> &'a str {
        let n = self.u32() as usize;
        let (s, rest) = self.0.split_at(n);
        self.0 = rest;
        std::str::from_utf8(s).unwrap()
    }
}

fn attribute(r: &mut Reader) -> Attribute {
    let kind = r.u8();
    let name = r.str();
    let value = StrTendril::from_slice(r.str());
    let (prefix, local) = match name.split_once(':') {
        Some((p, l)) if kind != 0 => (Some(Prefix::from(p)), l),
        _ => (None, name),
    };
    let namespace = match kind {
        1 => ns!(xlink),
        2 => ns!(xml),
        3 => ns!(xmlns),
        _ => ns!(),
    };
    Attribute { name: QualName::new(prefix, namespace, LocalName::from(local)), value }
}

pub(crate) fn replay<Sink: TreeSink>(
    sink: &Sink,
    top: Sink::Handle,
    input: &str,
    context: Option<&str>,
    scripting: bool,
) {
    let input = if std::env::var_os("FIBRIN_POISON").is_some() { "<x-poison></x-poison>" } else { input };
    let mut flags = scripting as u32;
    if std::env::var_os("FIBRIN_MATCH").is_some() {
        flags |= 4 | 8;
    }
    let tree = match context {
        None => take(unsafe { fb_parse(input.as_ptr(), input.len(), flags | 2) }),
        Some(c) => take(unsafe { fb_parse_fragment(input.as_ptr(), input.len(), c.as_ptr(), c.len(), flags) }),
    };
    let mut r = Reader(&tree);
    let quirks = r.u8();
    sink.set_quirks_mode(match quirks {
        1 => QuirksMode::LimitedQuirks,
        2 => QuirksMode::Quirks,
        _ => QuirksMode::NoQuirks,
    });
    let mut stack = vec![top];
    while let Some(parent) = stack.last().cloned() {
        match r.u8() {
            0 => {
                stack.pop();
            }
            1 => {
                let namespace = match r.u8() {
                    1 => ns!(svg),
                    2 => ns!(mathml),
                    _ => ns!(html),
                };
                let name = QualName::new(None, namespace, LocalName::from(r.str()));
                let count = r.u32();
                let attrs: Vec<Attribute> = (0..count).map(|_| attribute(&mut r)).collect();
                let mut flags = ElementFlags::default();
                flags.mathml_annotation_xml_integration_point = name.ns == ns!(mathml)
                    && &*name.local == "annotation-xml"
                    && attrs.iter().any(|a| {
                        &*a.name.local == "encoding"
                            && (a.value.eq_ignore_ascii_case("text/html") || a.value.eq_ignore_ascii_case("application/xhtml+xml"))
                    });
                let element = create_element_with_flags(sink, name, attrs, flags);
                sink.append(&parent, NodeOrText::AppendNode(element.clone()));
                stack.push(element.clone());
                if r.u8() == 1 {
                    let contents = sink.get_template_contents(&element);
                    stack.push(contents);
                }
            }
            2 => sink.append(&parent, NodeOrText::AppendText(StrTendril::from_slice(r.str()))),
            3 => {
                let comment = sink.create_comment(StrTendril::from_slice(r.str()));
                sink.append(&parent, NodeOrText::AppendNode(comment));
            }
            4 => {
                let name = StrTendril::from_slice(r.str());
                let public = StrTendril::from_slice(r.str());
                let system = StrTendril::from_slice(r.str());
                sink.append_doctype_to_document(name, public, system);
            }
            5 => {
                let target = StrTendril::from_slice(r.str());
                let data = StrTendril::from_slice(r.str());
                let pi = sink.create_pi(target, data);
                sink.append(&parent, NodeOrText::AppendNode(pi));
            }
            other => panic!("bad node kind {other}"),
        }
    }
}

fn create_element_with_flags<Sink: TreeSink>(
    sink: &Sink,
    name: QualName,
    attrs: Vec<Attribute>,
    flags: ElementFlags,
) -> Sink::Handle {
    if name.ns == ns!(html) && &*name.local == "template" {
        create_element(sink, name, attrs)
    } else {
        sink.create_element(name, attrs, flags)
    }
}
