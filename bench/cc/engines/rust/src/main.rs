//! html5ever and scraper drivers for `bench/cc`; see `bench/cc/PROTOCOL.md`.
use std::hint::black_box;
use std::io::Write;
use std::time::Instant;

use html5ever::tendril::TendrilSink;
use html5ever::tree_builder::TreeBuilderOpts;
use html5ever::{ns, parse_document, ParseOpts};
use markup5ever_rcdom::{Handle, NodeData, RcDom};
use scraper::{ElementRef, Html, HtmlTreeSink, Selector};

mod prep;

/// Scripting off, as every other engine here is run.
fn opts() -> ParseOpts {
    ParseOpts {
        tree_builder: TreeBuilderOpts { scripting_enabled: false, ..Default::default() },
        ..Default::default()
    }
}

fn rcdom(bytes: &[u8]) -> RcDom {
    parse_document(RcDom::default(), opts()).from_utf8().read_from(&mut &bytes[..]).unwrap()
}

/// `Html::parse_document` turns scripting on, so scraper's tree is built through its sink.
fn scraped(bytes: &[u8]) -> Html {
    let sink = HtmlTreeSink::new(Html::new_document());
    parse_document(sink, opts()).from_utf8().read_from(&mut &bytes[..]).unwrap()
}

#[derive(Default)]
struct Tally {
    count: usize,
    bytes: usize,
}

fn tally(found: &[String]) -> Tally {
    Tally { count: found.len(), bytes: found.iter().map(String::len).sum() }
}

fn name_of(node: &Handle) -> Option<&str> {
    match &node.data {
        NodeData::Element { name, .. } => Some(&name.local),
        _ => None,
    }
}

/// Every node under `root` in document order; template contents are not part of the tree.
fn walk(root: &Handle, mut visit: impl FnMut(&Handle)) {
    let mut stack = vec![root.clone()];
    while let Some(node) = stack.pop() {
        visit(&node);
        stack.extend(node.children.borrow().iter().rev().cloned());
    }
}

fn dom_links(doc: &RcDom) -> Tally {
    let mut found = Vec::new();
    walk(&doc.document, |node| {
        if let NodeData::Element { name, attrs, .. } = &node.data {
            if &*name.local == "a" {
                if let Some(a) = attrs.borrow().iter().find(|a| a.name.ns == ns!() && &*a.name.local == "href") {
                    found.push(a.value.to_string());
                }
            }
        }
    });
    tally(&found)
}

fn dom_tables(doc: &RcDom) -> Tally {
    let mut rows: Vec<Vec<String>> = Vec::new();
    // each entry carries whether a table is among its ancestors
    let mut stack = vec![(doc.document.clone(), false)];
    while let Some((node, in_table)) = stack.pop() {
        let name = name_of(&node);
        if in_table && name == Some("tr") {
            let cells = node.children.borrow();
            rows.push(
                cells
                    .iter()
                    .filter(|c| matches!(name_of(c), Some("td" | "th")))
                    .map(|c| {
                        let mut text = String::new();
                        walk(c, |n| {
                            if let NodeData::Text { contents } = &n.data {
                                text.push_str(&contents.borrow());
                            }
                        });
                        text
                    })
                    .collect(),
            );
        }
        let inside = in_table || name == Some("table");
        stack.extend(node.children.borrow().iter().rev().map(|c| (c.clone(), inside)));
    }
    Tally { count: rows.iter().map(Vec::len).sum(), bytes: rows.iter().flatten().map(String::len).sum() }
}

struct Queries {
    links: Selector,
    rows: Selector,
    five: [Selector; 5],
}

fn queries() -> Queries {
    let s = |css| Selector::parse(css).unwrap();
    Queries {
        links: s("a[href]"),
        rows: s("table tr"),
        five: [s("title"), s("meta[property^=\"og:\"]"), s("h1, h2, h3"), s("img[src]"), s("script[type=\"application/ld+json\"]")],
    }
}

fn links(doc: &Html, q: &Queries) -> Tally {
    let found: Vec<String> = doc.select(&q.links).filter_map(|e| e.value().attr("href").map(str::to_owned)).collect();
    tally(&found)
}

fn tables(doc: &Html, q: &Queries) -> Tally {
    let rows: Vec<Vec<String>> = doc
        .select(&q.rows)
        .map(|tr| {
            tr.children()
                .filter_map(ElementRef::wrap)
                .filter(|c| matches!(c.value().name(), "td" | "th"))
                .map(|c| c.text().collect())
                .collect()
        })
        .collect();
    Tally { count: rows.iter().map(Vec::len).sum(), bytes: rows.iter().flatten().map(String::len).sum() }
}

fn select(doc: &Html, q: &Queries) -> Tally {
    let mut found: Vec<String> = Vec::new();
    for (k, s) in q.five.iter().enumerate() {
        found.extend(doc.select(s).map(|e| match k {
            1 => e.value().attr("content").unwrap_or("").to_owned(),
            3 => e.value().attr("src").unwrap_or("").to_owned(),
            _ => e.text().collect(),
        }));
    }
    tally(&found)
}

fn push_line(out: &mut String, depth: usize, text: &str) {
    out.push_str("| ");
    for _ in 0..depth {
        out.push_str("  ");
    }
    out.push_str(text);
    out.push('\n');
}

/// The html5lib tree-construction format, iteratively: nesting depth is the page's choice.
fn dump(doc: &RcDom) -> String {
    enum Item {
        Node(Handle, usize),
        Content(usize),
    }
    fn children(stack: &mut Vec<Item>, node: &Handle, depth: usize) {
        stack.extend(node.children.borrow().iter().rev().map(|c| Item::Node(c.clone(), depth)));
    }
    let mut out = String::new();
    let mut stack = Vec::new();
    children(&mut stack, &doc.document, 0);
    while let Some(item) = stack.pop() {
        let (node, depth) = match item {
            Item::Content(depth) => {
                push_line(&mut out, depth, "content");
                continue;
            }
            Item::Node(node, depth) => (node, depth),
        };
        match &node.data {
            NodeData::Document => {}
            NodeData::Doctype { name, public_id, system_id } => {
                let ids = if public_id.is_empty() && system_id.is_empty() { String::new() } else { format!(" \"{public_id}\" \"{system_id}\"") };
                push_line(&mut out, depth, &format!("<!DOCTYPE {name}{ids}>"));
            }
            NodeData::Text { contents } => push_line(&mut out, depth, &format!("\"{}\"", &**contents.borrow())),
            NodeData::Comment { contents } => push_line(&mut out, depth, &format!("<!-- {} -->", &**contents)),
            NodeData::ProcessingInstruction { target, contents } => push_line(&mut out, depth, &format!("<?{target} {contents}?>")),
            NodeData::Element { name, attrs, template_contents, .. } => {
                let prefix = match name.ns {
                    ns!(svg) => "svg ",
                    ns!(mathml) => "math ",
                    _ => "",
                };
                push_line(&mut out, depth, &format!("<{prefix}{}>", &*name.local));
                let mut lines: Vec<String> = attrs
                    .borrow()
                    .iter()
                    .map(|a| {
                        let prefix = match a.name.ns {
                            ns!(xlink) => "xlink ",
                            ns!(xml) => "xml ",
                            ns!(xmlns) => "xmlns ",
                            _ => "",
                        };
                        format!("{prefix}{}=\"{}\"", &*a.name.local, &*a.value)
                    })
                    .collect();
                lines.sort();
                for line in lines {
                    push_line(&mut out, depth + 1, &line);
                }
                // pushed first, so visited after the contents
                children(&mut stack, &node, depth + 1);
                if let Some(contents) = template_contents.borrow().as_ref() {
                    children(&mut stack, contents, depth + 2);
                    stack.push(Item::Content(depth + 1));
                }
            }
        }
    }
    out
}

fn read_list(path: &str) -> Vec<Vec<u8>> {
    std::fs::read_to_string(path).unwrap().lines().map(|p| std::fs::read(p).unwrap()).collect()
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if args[1] == "prep" {
        return prep::run(&args[2..]);
    }
    let (engine, mode) = (args[1].as_str(), args[2].as_str());
    let is_scraper = engine == "scraper";
    let out = std::io::stdout();
    let mut out = out.lock();
    match mode {
        "dump" => out.write_all(dump(&rcdom(&std::fs::read(&args[3]).unwrap())).as_bytes()).unwrap(),
        "once" => {
            let bytes = std::fs::read(&args[3]).unwrap();
            let q = queries();
            let what = args[4].as_str();
            let start = Instant::now();
            let (parse, work, t) = if is_scraper {
                let doc = scraped(&bytes);
                let parse = start.elapsed();
                let t = match what {
                    "links" => links(&doc, &q),
                    "tables" => tables(&doc, &q),
                    "select" => select(&doc, &q),
                    _ => Tally::default(),
                };
                (parse, start.elapsed() - parse, t)
            } else {
                let doc = rcdom(&bytes);
                let parse = start.elapsed();
                let t = match what {
                    "links" => dom_links(&doc),
                    "tables" => dom_tables(&doc),
                    _ => Tally::default(),
                };
                (parse, start.elapsed() - parse, t)
            };
            writeln!(out, "t 0 {} {} {}", parse.as_nanos(), work.as_nanos(), t.count).unwrap();
        }
        "parse" | "work" => {
            let inputs = read_list(&args[3]);
            let (warm, timed): (usize, usize) = (args[4].parse().unwrap(), args[5].parse().unwrap());
            let q = queries();
            let ns = |from: Instant, to: Instant| (to - from).as_nanos();
            for pass in 0..warm + timed {
                let tag = if pass < warm { "w" } else { "t" };
                for (i, bytes) in inputs.iter().enumerate() {
                    if mode == "parse" {
                        let start = Instant::now();
                        if is_scraper {
                            black_box(scraped(bytes));
                        } else {
                            black_box(rcdom(bytes));
                        }
                        writeln!(out, "{tag} {i} {}", start.elapsed().as_nanos()).unwrap();
                        continue;
                    }
                    let (times, a, b, c) = if is_scraper {
                        let t0 = Instant::now();
                        let doc = scraped(bytes);
                        let t1 = Instant::now();
                        let a = links(&doc, &q);
                        let t2 = Instant::now();
                        let b = tables(&doc, &q);
                        let t3 = Instant::now();
                        let c = select(&doc, &q);
                        let t4 = Instant::now();
                        ([ns(t0, t1), ns(t1, t2), ns(t2, t3), ns(t3, t4)], a, b, Some(c))
                    } else {
                        let t0 = Instant::now();
                        let doc = rcdom(bytes);
                        let t1 = Instant::now();
                        let a = dom_links(&doc);
                        let t2 = Instant::now();
                        let b = dom_tables(&doc);
                        let t3 = Instant::now();
                        ([ns(t0, t1), ns(t1, t2), ns(t2, t3), 0], a, b, None)
                    };
                    let (hits, hit_bytes) = c.map_or((-1, -1), |c| (c.count as i64, c.bytes as i64));
                    writeln!(out, "{tag} {i} {} {} {} {} {} {} {} {} {hits} {hit_bytes}", times[0], times[1], times[2], times[3], a.count, a.bytes, b.count, b.bytes).unwrap();
                }
            }
        }
        _ => std::process::exit(2),
    }
}
