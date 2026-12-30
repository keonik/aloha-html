use std::io::Write;

use html5ever::tendril::TendrilSink;
use html5ever::tree_builder::TreeBuilderOpts;
use html5ever::{parse_document, ParseOpts};
use markup5ever_rcdom::{Handle, NodeData, RcDom};

fn line(out: &mut String, d: usize, s: &str) {
    if !out.is_empty() {
        out.push('\n');
    }
    out.push_str("| ");
    out.push_str(&"  ".repeat(d));
    out.push_str(s);
}

fn element(out: &mut String, d: usize, prefix: &str, name: &str, mut attrs: Vec<(String, String)>) -> usize {
    line(out, d, &format!("<{prefix}{name}>"));
    attrs.sort();
    for (k, v) in attrs {
        line(out, d + 1, &format!("{k}=\"{v}\""));
    }
    if name == "template" && prefix.is_empty() {
        line(out, d + 1, "content");
        return d + 2;
    }
    d + 1
}

fn walk(out: &mut String, h: &Handle, d: usize) {
    let kids = |out: &mut String, h: &Handle, d| h.children.borrow().iter().for_each(|c| walk(out, c, d));
    match &h.data {
        NodeData::Document => kids(out, h, d),
        NodeData::Text { contents } => line(out, d, &format!("\"{}\"", &**contents.borrow())),
        NodeData::Comment { contents } => line(out, d, &format!("<!-- {} -->", &**contents)),
        NodeData::Doctype { name, public_id, system_id } => {
            let ids = if public_id.is_empty() && system_id.is_empty() {
                String::new()
            } else {
                format!(" \"{}\" \"{}\"", &**public_id, &**system_id)
            };
            line(out, d, &format!("<!DOCTYPE {}{ids}>", &**name));
        }
        NodeData::Element { name, attrs, template_contents, .. } => {
            let prefix = match &*name.ns {
                "http://www.w3.org/2000/svg" => "svg ",
                "http://www.w3.org/1998/Math/MathML" => "math ",
                _ => "",
            };
            let attrs = attrs
                .borrow()
                .iter()
                .map(|a| {
                    let k = match &a.name.prefix {
                        Some(p) if !p.is_empty() => format!("{} {}", &**p, &*a.name.local),
                        _ => a.name.local.to_string(),
                    };
                    (k, a.value.to_string())
                })
                .collect();
            let inner = element(out, d, prefix, &name.local, attrs);
            match &*template_contents.borrow() {
                Some(t) => kids(out, t, inner),
                None => kids(out, h, inner),
            }
        }
        _ => {}
    }
}

fn tl_walk(out: &mut String, dom: &tl::VDom, h: tl::NodeHandle, d: usize) {
    match h.get(dom.parser()).unwrap() {
        tl::Node::Raw(t) => line(out, d, &format!("\"{}\"", t.as_utf8_str())),
        tl::Node::Comment(c) => {
            let s = c.as_utf8_str();
            let s = s.strip_prefix("<!--").and_then(|x| x.strip_suffix("-->")).unwrap_or(&s);
            line(out, d, &format!("<!-- {s} -->"));
        }
        tl::Node::Tag(t) => {
            let attrs = t
                .attributes()
                .iter()
                .map(|(k, v)| (k.to_string(), v.map(|v| v.to_string()).unwrap_or_default()))
                .collect();
            let inner = element(out, d, "", &t.name().as_utf8_str(), attrs);
            for c in t.children().top().iter() {
                tl_walk(out, dom, *c, inner);
            }
        }
    }
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let mut results = Vec::new();
    for i in 0.. {
        let Ok(bytes) = std::fs::read(format!("{}/{i}.html", args[2])) else { break };
        let mut out = String::new();
        if args[1] == "html5ever" {
            let opts = ParseOpts {
                tree_builder: TreeBuilderOpts { scripting_enabled: false, ..Default::default() },
                ..Default::default()
            };
            let dom = parse_document(RcDom::default(), opts).from_utf8().read_from(&mut &bytes[..]).unwrap();
            walk(&mut out, &dom.document, 0);
        } else {
            let text = String::from_utf8_lossy(&bytes);
            match tl::parse(&text, tl::ParserOptions::default()) {
                Ok(dom) => dom.children().iter().for_each(|h| tl_walk(&mut out, &dom, *h, 0)),
                Err(_) => out.push_str("ERROR"),
            };
        }
        results.push(out);
    }
    std::io::stdout().write_all(results.join("\x01\x02NEXT\x02\x01").as_bytes()).unwrap();
}
