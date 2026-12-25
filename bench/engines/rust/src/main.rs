//! Same protocol as `bench/engines/marrow/main.blood`. ENGINE is `html5ever` (parse, dump) or `scraper`.
use std::hint::black_box;
use std::io::Write;
use std::time::Instant;

use html5ever::tendril::TendrilSink;
use html5ever::tree_builder::TreeBuilderOpts;
use html5ever::{parse_document, ParseOpts};
use markup5ever_rcdom::{RcDom, SerializableHandle};
use scraper::{Html, HtmlTreeSink, Selector};

include!("selectors.rs");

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

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let (engine, cmd) = (args[1].as_str(), args[2].as_str());
    let bytes = std::fs::read(&args[3]).unwrap();
    let n: usize = args.get(4).map_or(0, |s| s.parse().unwrap());
    let selectors: Vec<Selector> = SELECTORS.iter().map(|s| Selector::parse(s).unwrap()).collect();
    let mut out = String::new();
    match (engine, cmd) {
        ("html5ever", "parse") => {
            for _ in 0..n {
                let start = Instant::now();
                black_box(rcdom(&bytes));
                out += &format!("{}\n", start.elapsed().as_nanos());
            }
        }
        ("scraper", "parse") => {
            for _ in 0..n {
                let start = Instant::now();
                black_box(scraped(&bytes));
                out += &format!("{}\n", start.elapsed().as_nanos());
            }
        }
        ("scraper", "query") => {
            let doc = scraped(&bytes);
            let mut check = 0;
            for _ in 0..n {
                let start = Instant::now();
                check = selectors.iter().map(|s| doc.select(s).count()).sum::<usize>();
                out += &format!("{}\n", start.elapsed().as_nanos());
            }
            out += &format!("check {check}\n");
        }
        ("scraper", "counts") => {
            let doc = scraped(&bytes);
            let counts: Vec<String> = selectors.iter().map(|s| doc.select(s).count().to_string()).collect();
            out = counts.join(" ") + "\n";
        }
        ("html5ever", "dump") => {
            let doc: SerializableHandle = rcdom(&bytes).document.clone().into();
            let mut buf = Vec::new();
            html5ever::serialize(&mut buf, &doc, Default::default()).unwrap();
            std::io::stdout().write_all(&buf).unwrap();
        }
        _ => std::process::exit(2),
    }
    std::io::stdout().write_all(out.as_bytes()).unwrap();
}
