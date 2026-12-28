use html5ever::tendril::TendrilSink;
use html5ever::tokenizer::{states, BufferQueue, Token, TokenSink, TokenSinkResult, Tokenizer, TokenizerOpts};
use html5ever::{ns, parse_document, parse_fragment, LocalName, ParseOpts, QualName};
use markup5ever_rcdom::{Handle, NodeData, RcDom};
use serde_json::{json, Value};
use std::cell::RefCell;
use std::io::{Read, Write};

fn put(out: &mut Vec<u8>, s: &str) {
    out.extend((s.len() as u32).to_le_bytes());
    out.extend(s.as_bytes());
}

fn write(node: &Handle, out: &mut Vec<u8>) {
    match &node.data {
        NodeData::Document => {}
        NodeData::Doctype { name, public_id, system_id } => {
            out.push(4);
            put(out, name);
            put(out, public_id);
            put(out, system_id);
        }
        NodeData::Text { contents } => {
            out.push(2);
            put(out, &contents.borrow());
        }
        NodeData::Comment { contents } => {
            out.push(3);
            put(out, contents);
        }
        NodeData::ProcessingInstruction { target, contents } => {
            out.push(5);
            put(out, target);
            put(out, contents);
        }
        NodeData::Element { name, attrs, template_contents, .. } => {
            out.push(1);
            out.push(if name.ns == ns!(svg) { 1 } else if name.ns == ns!(mathml) { 2 } else { 0 });
            put(out, &name.local);
            let attrs = attrs.borrow();
            out.extend((attrs.len() as u32).to_le_bytes());
            for a in attrs.iter() {
                out.push(if a.name.ns == ns!(xlink) { 1 } else if a.name.ns == ns!(xml) { 2 } else if a.name.ns == ns!(xmlns) { 3 } else { 0 });
                match &a.name.prefix {
                    Some(p) if !p.is_empty() => put(out, &format!("{}:{}", p, a.name.local)),
                    _ => put(out, &a.name.local),
                }
                put(out, &a.value);
            }
            match &*template_contents.borrow() {
                Some(content) => {
                    out.push(1);
                    for c in content.children.borrow().iter() {
                        write(c, out);
                    }
                    out.push(0);
                }
                None => out.push(0),
            }
            for c in node.children.borrow().iter() {
                write(c, out);
            }
            out.push(0);
        }
    }
}

fn tree(input: &[u8], context: Option<&str>, scripting: bool) -> Vec<u8> {
    let mut opts = ParseOpts::default();
    opts.tree_builder.scripting_enabled = scripting;
    let text = String::from_utf8_lossy(input);
    let dom: RcDom = match context {
        None => parse_document(RcDom::default(), opts).one(&*text),
        Some(context) => {
            let (namespace, local) = match context.split_once(' ') {
                Some(("svg", l)) => (ns!(svg), l),
                Some((_, l)) => (ns!(mathml), l),
                None => (ns!(html), context),
            };
            let name = QualName::new(None, namespace, LocalName::from(local));
            parse_fragment(RcDom::default(), opts, name, vec![], scripting).one(&*text)
        }
    };
    let mut out = vec![0u8];
    let top = match context {
        None => dom.document.clone(),
        Some(_) => dom.document.children.borrow()[0].clone(),
    };
    for c in top.children.borrow().iter() {
        write(c, &mut out);
    }
    out.push(0);
    out
}

#[derive(Default)]
struct Log(RefCell<Vec<Value>>);

impl TokenSink for Log {
    type Handle = ();
    fn process_token(&self, token: Token, _line: u64) -> TokenSinkResult<()> {
        use html5ever::tokenizer::TagKind;
        let mut log = self.0.borrow_mut();
        match token {
            Token::CharacterTokens(t) => log.push(json!(["C", &*t])),
            Token::NullCharacterToken => log.push(json!(["C", "\0"])),
            Token::CommentToken(t) => log.push(json!(["M", &*t])),
            Token::DoctypeToken(d) => log.push(json!(["D", d.name.as_deref(), d.public_id.as_deref(), d.system_id.as_deref(), !d.force_quirks])),
            Token::TagToken(t) => log.push(match t.kind {
                TagKind::StartTag => json!(["S", &*t.name, t.attrs.iter().map(|a| json!([&*a.name.local, &*a.value])).collect::<Vec<_>>(), t.self_closing]),
                TagKind::EndTag => json!(["E", &*t.name]),
            }),
            _ => {}
        }
        TokenSinkResult::Continue
    }
}

fn tokens(input: &[u8], state: u8, last: &str) -> Vec<u8> {
    let initial = match state {
        1 => states::State::Plaintext,
        2 => states::State::RawData(states::Rcdata),
        3 => states::State::RawData(states::Rawtext),
        4 => states::State::RawData(states::ScriptData),
        5 => states::State::CdataSection,
        _ => states::State::Data,
    };
    let opts = TokenizerOpts {
        initial_state: Some(initial),
        last_start_tag_name: (!last.is_empty()).then(|| last.to_string()),
        discard_bom: false,
        ..Default::default()
    };
    let tokenizer = Tokenizer::new(Log::default(), opts);
    let queue = BufferQueue::default();
    queue.push_back(String::from_utf8_lossy(input).as_ref().into());
    while !matches!(tokenizer.feed(&queue), html5ever::TokenizerResult::Done) {}
    tokenizer.end();
    let log = tokenizer.sink.0.take();
    serde_json::to_vec(&log).unwrap()
}

fn main() {
    let mut stdin = std::io::stdin().lock();
    let mut stdout = std::io::stdout().lock();
    loop {
        let mut size = [0u8; 4];
        if stdin.read_exact(&mut size).is_err() {
            return;
        }
        let mut frame = vec![0u8; u32::from_le_bytes(size) as usize];
        stdin.read_exact(&mut frame).unwrap();
        let n = u16::from_le_bytes([frame[3], frame[4]]) as usize;
        let arg = String::from_utf8_lossy(&frame[5..5 + n]).into_owned();
        let input = &frame[5 + n..];
        let reply = std::panic::catch_unwind(|| match frame[0] {
            1 => tree(input, None, frame[1] != 0),
            2 => tree(input, Some(&arg), frame[1] != 0),
            _ => tokens(input, frame[2], &arg),
        });
        let (status, body) = match reply {
            Ok(body) => (0u8, body),
            Err(_) => (2u8, b"panic".to_vec()),
        };
        stdout.write_all(&(body.len() as u32 + 1).to_le_bytes()).unwrap();
        stdout.write_all(&[status]).unwrap();
        stdout.write_all(&body).unwrap();
        stdout.flush().unwrap();
    }
}
