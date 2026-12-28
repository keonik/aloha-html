"""Put Fibrin behind html5ever's driver in a copy of the source. The tokenizer and tree builder
stay for the tests that drive them directly; parse_document and parse_fragment stop using them."""
import shutil
import sys

root, here = sys.argv[1], sys.argv[2]
shutil.copy(here + "/fibrin.rs", root + "/html5ever/src/fibrin.rs")


def edit(path, old, new, count=1):
    path = root + path
    source = open(path).read()
    assert source.count(old) == count, (path, old, source.count(old))
    open(path, "w").write(source.replace(old, new))


edit("/html5ever/src/lib.rs", "mod macros;\n", "mod macros;\nmod fibrin;\n")

driver = "/html5ever/src/driver.rs"
edit(driver, "        input_buffer: BufferQueue::default(),\n    }\n}\n\n/// Parse an HTML fragment",
     "        input_buffer: BufferQueue::default(),\n        fibrin: Default::default(),\n    }\n}\n\n/// Parse an HTML fragment")
edit(driver, """    let context_elem = create_element(&sink, context_name, context_attrs);
    parse_fragment_for_element(
        sink,
        opts,
        context_elem,
        context_element_allows_scripting,
        None,
    )""", """    let context = match context_name.ns {
        crate::ns!(svg) => format!("svg {}", context_name.local),
        crate::ns!(mathml) => format!("math {}", context_name.local),
        _ => context_name.local.to_string(),
    };
    let context_elem = create_element(&sink, context_name, context_attrs);
    let mut parser = parse_fragment_for_element(
        sink,
        opts,
        context_elem,
        context_element_allows_scripting,
        None,
    );
    parser.fibrin.context = Some(context);
    parser""")
edit(driver, "    let tree_builder =\n        TreeBuilder::new_for_fragment(sink, context_element, form_element, opts.tree_builder);",
     """    let scripting = opts.tree_builder.scripting_enabled;
    let name = sink.elem_name(&context_element);
    let context = match *crate::interface::ElemName::ns(&name) {
        crate::ns!(svg) => format!("svg {}", crate::interface::ElemName::local_name(&name)),
        crate::ns!(mathml) => format!("math {}", crate::interface::ElemName::local_name(&name)),
        _ => crate::interface::ElemName::local_name(&name).to_string(),
    };
    drop(name);
    let tree_builder =
        TreeBuilder::new_for_fragment(sink, context_element, form_element, opts.tree_builder);""")
edit(driver, "    Parser {\n        tokenizer,\n        input_buffer: BufferQueue::default(),\n    }",
     """    Parser {
        tokenizer,
        input_buffer: BufferQueue::default(),
        fibrin: Buffered { text: Default::default(), context: Some(context), scripting },
    }""")
edit(driver, "    let tb = TreeBuilder::new(sink, opts.tree_builder);", "    let scripting = opts.tree_builder.scripting_enabled;\n    let tb = TreeBuilder::new(sink, opts.tree_builder);")
edit(driver, "        fibrin: Default::default(),\n", "        fibrin: Buffered { text: Default::default(), context: None, scripting },\n")
edit(driver, "    pub input_buffer: BufferQueue,\n}\n", """    pub input_buffer: BufferQueue,
    fibrin: Buffered,
}

/// What `process` collects for `finish` to parse: Fibrin's C bridge takes the whole input.
struct Buffered {
    text: std::cell::RefCell<String>,
    context: Option<String>,
    scripting: bool,
}
""")
edit(driver, """        self.input_buffer.push_back(t);
        self.loop_until_done();""", """        self.fibrin.text.borrow_mut().push_str(&t);""")
edit(driver, """        self.loop_until_done();

        assert!(
            self.input_buffer.is_empty(),
            "parser finished with remaining input"
        );
        self.tokenizer.end();
        self.tokenizer.sink.sink.finish()""", """        let builder = self.tokenizer.sink;
        let top = match self.fibrin.context {
            Some(_) => builder.fibrin_root(),
            None => builder.sink.get_document(),
        };
        let text = self.fibrin.text.into_inner();
        // the tokenizer's default: a leading byte order mark is dropped
        let text = text.strip_prefix('\\u{feff}').unwrap_or(&text);
        crate::fibrin::replay(&builder.sink, top, text, self.fibrin.context.as_deref(), self.fibrin.scripting);
        builder.sink.finish()""")

edit(driver, "    fn loop_until_done(&self) {", "    #[allow(dead_code)]\n    fn loop_until_done(&self) {")

edit("/html5ever/src/tree_builder/mod.rs", "    pub fn new_for_fragment(\n",
     """    /// The root element that fragment parsing builds under.
    pub(crate) fn fibrin_root(&self) -> Handle {
        self.open_elems.borrow()[0].clone()
    }

    pub fn new_for_fragment(
""")
