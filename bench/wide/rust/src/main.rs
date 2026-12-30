use std::hint::black_box;
use std::time::{Duration, Instant};

use html5ever::tendril::TendrilSink;
use html5ever::tree_builder::TreeBuilderOpts;
use html5ever::{parse_document, ParseOpts};
use markup5ever_rcdom::{Handle, NodeData, RcDom};
use scraper::{Html, HtmlTreeSink, Selector};

fn opts() -> ParseOpts {
    ParseOpts {
        tree_builder: TreeBuilderOpts { scripting_enabled: false, ..Default::default() },
        ..Default::default()
    }
}

fn rcdom(bytes: &[u8]) -> RcDom {
    parse_document(RcDom::default(), opts()).from_utf8().read_from(&mut &bytes[..]).unwrap()
}

fn scraped(bytes: &[u8]) -> Html {
    let sink = HtmlTreeSink::new(Html::new_document());
    parse_document(sink, opts()).from_utf8().read_from(&mut &bytes[..]).unwrap()
}

fn tl_parse(bytes: &[u8]) -> tl::VDom<'_> {
    tl::parse(std::str::from_utf8(bytes).unwrap(), tl::ParserOptions::default()).unwrap()
}

fn lolhtml(bytes: &[u8]) -> usize {
    let mut elements = 0;
    let mut rewriter = lol_html::HtmlRewriter::new(
        lol_html::Settings::new().append_element_content_handler(lol_html::element!("*", |_el| {
            elements += 1;
            Ok(())
        })),
        |out: &[u8]| {
            black_box(out);
        },
    );
    rewriter.write(bytes).unwrap();
    rewriter.end().unwrap();
    elements
}

fn html5gum_tokens(bytes: &[u8]) -> usize {
    let mut start_tags = 0;
    for token in html5gum::Tokenizer::new(bytes) {
        let Ok(token) = token;
        if matches!(token, html5gum::Token::StartTag(_)) {
            start_tags += 1;
        }
        black_box(token);
    }
    start_tags
}

fn rc_elements(h: &Handle) -> usize {
    let own = matches!(h.data, NodeData::Element { .. }) as usize;
    own + h.children.borrow().iter().map(rc_elements).sum::<usize>()
}

fn run(spec: &str, mut parse: impl FnMut()) {
    let v: Vec<u64> = spec.split(',').map(|x| x.parse().unwrap()).collect();
    let mut out = String::new();
    for (tag, ms, n) in [("w", v[0], v[1]), ("t", v[2], v[3])] {
        let (begin, mut i) = (Instant::now(), 0);
        while i < n || begin.elapsed() < Duration::from_millis(ms) {
            let start = Instant::now();
            parse();
            out += &format!("{tag} {}\n", start.elapsed().as_nanos());
            i += 1;
        }
    }
    print!("{out}");
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let (engine, spec) = (args[1].as_str(), args[3].as_str());
    let bytes = std::fs::read(&args[2]).unwrap();
    let b = &bytes[..];
    if spec == "count" {
        let n = match engine {
            "html5ever" => rc_elements(&rcdom(b).document),
            "scraper" => scraped(b).select(&Selector::parse("*").unwrap()).count(),
            "tl" => tl_parse(b).nodes().iter().filter(|n| n.as_tag().is_some()).count(),
            "lol_html" => lolhtml(b),
            "html5gum" => html5gum_tokens(b),
            _ => std::process::exit(2),
        };
        println!("{n}");
        return;
    }
    match engine {
        "html5ever" => run(spec, || drop(black_box(rcdom(b)))),
        "scraper" => run(spec, || drop(black_box(scraped(b)))),
        "tl" => run(spec, || drop(black_box(tl_parse(black_box(b))))),
        "lol_html" => run(spec, || {
            black_box(lolhtml(black_box(b)));
        }),
        "html5gum" => run(spec, || {
            black_box(html5gum_tokens(black_box(b)));
        }),
        _ => std::process::exit(2),
    }
}
