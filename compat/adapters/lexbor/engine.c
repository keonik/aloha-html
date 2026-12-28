#include <stdio.h>
#include <stdlib.h>
#include <string.h>

#include <lexbor/encoding/encoding.h>
#include <lexbor/html/encoding.h>
#include <lexbor/html/html.h>
#include <lexbor/dom/dom.h>
#include <lexbor/html/tokenizer.h>
#include <lexbor/html/tokenizer/state.h>
#include <lexbor/html/tokenizer/state_rawtext.h>
#include <lexbor/html/tokenizer/state_rcdata.h>
#include <lexbor/html/tokenizer/state_script.h>

typedef struct { char *p; size_t n, cap; } buf_t;

static void add(buf_t *b, const void *s, size_t n) {
    if (b->n + n > b->cap) {
        b->cap = (b->n + n) * 2 + 64;
        b->p = realloc(b->p, b->cap);
    }
    memcpy(b->p + b->n, s, n);
    b->n += n;
}
static void byte(buf_t *b, unsigned char c) { add(b, &c, 1); }
static void u32(buf_t *b, uint32_t v) { add(b, &v, 4); }
static void str(buf_t *b, const void *s, size_t n) { u32(b, (uint32_t) n); if (n) add(b, s, n); }
static void lit(buf_t *b, const char *s) { add(b, s, strlen(s)); }

static void walk(buf_t *b, lxb_dom_node_t *node);

static void children(buf_t *b, lxb_dom_node_t *node) {
    for (lxb_dom_node_t *c = node->first_child; c != NULL; c = c->next) walk(b, c);
}

static void walk(buf_t *b, lxb_dom_node_t *node) {
    size_t n = 0, m = 0;
    const lxb_char_t *s, *t;
    switch (node->type) {
    case LXB_DOM_NODE_TYPE_ELEMENT: {
        lxb_dom_element_t *el = lxb_dom_interface_element(node);
        byte(b, 1);
        byte(b, node->ns == LXB_NS_SVG ? 1 : node->ns == LXB_NS_MATH ? 2 : 0);
        s = lxb_dom_element_qualified_name(el, &n);
        str(b, s, n);
        uint32_t count = 0;
        for (lxb_dom_attr_t *a = el->first_attr; a != NULL; a = a->next) count++;
        u32(b, count);
        for (lxb_dom_attr_t *a = el->first_attr; a != NULL; a = a->next) {
            byte(b, a->node.ns == LXB_NS_XLINK ? 1 : a->node.ns == LXB_NS_XML ? 2 : a->node.ns == LXB_NS_XMLNS ? 3 : 0);
            s = lxb_dom_attr_qualified_name(a, &n);
            str(b, s, n);
            t = lxb_dom_attr_value(a, &m);
            str(b, t, m);
        }
        if (node->local_name == LXB_TAG_TEMPLATE && node->ns == LXB_NS_HTML
            && lxb_html_interface_template(node)->content != NULL) {
            byte(b, 1);
            children(b, &lxb_html_interface_template(node)->content->node);
            byte(b, 0);
        } else {
            byte(b, 0);
        }
        children(b, node);
        byte(b, 0);
        break;
    }
    case LXB_DOM_NODE_TYPE_TEXT:
    case LXB_DOM_NODE_TYPE_COMMENT: {
        lxb_dom_character_data_t *cd = lxb_dom_interface_character_data(node);
        byte(b, node->type == LXB_DOM_NODE_TYPE_TEXT ? 2 : 3);
        str(b, cd->data.data, cd->data.length);
        break;
    }
    case LXB_DOM_NODE_TYPE_PROCESSING_INSTRUCTION: {
        lxb_dom_processing_instruction_t *pi = lxb_dom_interface_processing_instruction(node);
        byte(b, 5);
        str(b, pi->target.data, pi->target.length);
        str(b, pi->char_data.data.data, pi->char_data.data.length);
        break;
    }
    case LXB_DOM_NODE_TYPE_DOCUMENT_TYPE: {
        lxb_dom_document_type_t *dt = lxb_dom_interface_document_type(node);
        byte(b, 4);
        s = lxb_dom_document_type_name(dt, &n);
        str(b, s, n);
        s = lxb_dom_document_type_public_id(dt, &n);
        str(b, s, n);
        s = lxb_dom_document_type_system_id(dt, &n);
        str(b, s, n);
        break;
    }
    default:
        break;
    }
}

static int tree(buf_t *out, const char *ctx, int scripting, const lxb_char_t *html, size_t len) {
    lxb_html_parser_t *parser = lxb_html_parser_create();
    if (lxb_html_parser_init(parser) != LXB_STATUS_OK) return 2;
    lxb_html_tree_scripting_set(parser->tree, scripting != 0);
    lxb_dom_node_t *root;
    lxb_html_document_t *doc;
    if (ctx[0] == 0) {
        doc = lxb_html_parse(parser, html, len);
        if (doc == NULL) return 2;
        root = lxb_dom_interface_node(doc);
    } else {
        const char *name = ctx;
        lxb_ns_id_t ns = LXB_NS_HTML;
        if (strncmp(ctx, "svg ", 4) == 0) { ns = LXB_NS_SVG; name = ctx + 4; }
        else if (strncmp(ctx, "math ", 5) == 0) { ns = LXB_NS_MATH; name = ctx + 5; }
        lexbor_hash_t *tags = lexbor_hash_create();
        lexbor_hash_init(tags, 16, sizeof(lxb_tag_data_t));
        lxb_tag_id_t id = lxb_tag_id_by_name(tags, (const lxb_char_t *) name, strlen(name));
        if (id == LXB_TAG__UNDEF) return 1;
        root = lxb_html_parse_fragment_by_tag_id(parser, NULL, id, ns, html, len);
        lexbor_hash_destroy(tags, true);
        if (root == NULL) return 2;
        doc = lxb_html_interface_document(root->owner_document);
    }
    byte(out, 0);
    children(out, root);
    byte(out, 0);
    lxb_html_document_destroy(doc);
    lxb_html_parser_destroy(parser);
    return 0;
}

static void json_bytes(buf_t *b, const lxb_char_t *s, size_t n) {
    byte(b, '"');
    for (size_t i = 0; i < n; i++) {
        unsigned char c = s[i];
        if (c == '"' || c == '\\') { byte(b, '\\'); byte(b, c); }
        else if (c < 0x20) { char e[8]; snprintf(e, sizeof e, "\\u%04x", c); lit(b, e); }
        else byte(b, c);
    }
    byte(b, '"');
}

static buf_t *tokens_out;
static int token_count;

static lxb_html_token_t *token_done(lxb_html_tokenizer_t *tkz, lxb_html_token_t *token, void *ctx) {
    buf_t *b = tokens_out;
    size_t n = 0;
    const lxb_char_t *s;
    if (token->tag_id == LXB_TAG__END_OF_FILE) return token;
    if (token_count++) byte(b, ',');
    if (token->tag_id == LXB_TAG__TEXT) {
        lit(b, "[\"C\",");
        json_bytes(b, token->text_start, token->text_end - token->text_start);
    } else if (token->tag_id == LXB_TAG__EM_COMMENT) {
        lit(b, "[\"M\",");
        json_bytes(b, token->text_start, token->text_end - token->text_start);
    } else if (token->tag_id == LXB_TAG__EM_DOCTYPE) {
        lxb_html_token_attr_t *a = token->attr_first, *pub = NULL, *sys = NULL;
        lit(b, "[\"D\",");
        if (a != NULL && a->name_begin != NULL) {
            s = lxb_html_token_attr_name(a, &n);
            json_bytes(b, s, n);
        } else lit(b, "null");
        a = a != NULL ? a->next : NULL;
        if (a != NULL && a->name->attr_id == LXB_DOM_ATTR_PUBLIC) { pub = a; sys = a->next; }
        else if (a != NULL && a->name->attr_id == LXB_DOM_ATTR_SYSTEM) sys = a;
        byte(b, ',');
        if (pub != NULL && pub->value_begin != NULL) json_bytes(b, pub->value, pub->value_size); else lit(b, "null");
        byte(b, ',');
        if (sys != NULL && sys->value_begin != NULL) json_bytes(b, sys->value, sys->value_size); else lit(b, "null");
        lit(b, (token->type & LXB_HTML_TOKEN_TYPE_FORCE_QUIRKS) ? ",false" : ",true");
    } else {
        const lxb_tag_data_t *data = lxb_tag_data_by_id(token->tag_id);
        int close = token->type & LXB_HTML_TOKEN_TYPE_CLOSE;
        lit(b, close ? "[\"E\"," : "[\"S\",");
        json_bytes(b, lexbor_hash_entry_str(&data->entry), data->entry.length);
        if (!close) {
            lit(b, ",[");
            for (lxb_html_token_attr_t *a = token->attr_first; a != NULL; a = a->next) {
                if (a != token->attr_first) byte(b, ',');
                byte(b, '[');
                s = lxb_html_token_attr_name(a, &n);
                json_bytes(b, s, n);
                byte(b, ',');
                json_bytes(b, a->value, a->value_size);
                byte(b, ']');
            }
            lit(b, (token->type & LXB_HTML_TOKEN_TYPE_CLOSE_SELF) ? "],true" : "],false");
        }
    }
    byte(b, ']');
    return token;
}

static int tokens(buf_t *out, int state, const char *last, const lxb_char_t *html, size_t len) {
    lxb_html_tokenizer_t *tkz = lxb_html_tokenizer_create();
    if (lxb_html_tokenizer_init(tkz) != LXB_STATUS_OK) return 2;
    lxb_html_tokenizer_tags_make(tkz, 128);
    lxb_html_tokenizer_attrs_make(tkz, 128);
    lxb_html_tokenizer_callback_token_done_set(tkz, token_done, NULL);
    lxb_html_tokenizer_input_validation_set(tkz, true);
    if (last[0] != 0) tkz->tmp_tag_id = lxb_tag_id_by_name(tkz->tags, (const lxb_char_t *) last, strlen(last));
    switch (state) {
    case 1: tkz->state = lxb_html_tokenizer_state_plaintext_before; break;
    case 2: tkz->state = lxb_html_tokenizer_state_rcdata_before; break;
    case 3: tkz->state = lxb_html_tokenizer_state_rawtext_before; break;
    case 4: tkz->state = lxb_html_tokenizer_state_script_data_before; break;
    case 5: tkz->state = lxb_html_tokenizer_state_cdata_section_before; break;
    default: tkz->state = lxb_html_tokenizer_state_data_before; break;
    }
    tokens_out = out;
    token_count = 0;
    byte(out, '[');
    if (lxb_html_tokenizer_begin(tkz) != LXB_STATUS_OK) return 2;
    if (lxb_html_tokenizer_chunk(tkz, html, len) != LXB_STATUS_OK) return 2;
    lxb_html_tokenizer_end(tkz);
    byte(out, ']');
    lxb_html_tokenizer_tags_destroy(tkz);
    lxb_html_tokenizer_attrs_destroy(tkz);
    lxb_html_tokenizer_destroy(tkz);
    return 0;
}

static int encoding(buf_t *out, const lxb_char_t *data, size_t len) {
    lxb_encoding_t enc = lxb_encoding_bom_sniff(data, len);
    if (enc != LXB_ENCODING_DEFAULT) {
        lit(out, (const char *) lxb_encoding_data(enc)->name);
        return 0;
    }
    lxb_html_encoding_t em;
    if (lxb_html_encoding_init(&em) != LXB_STATUS_OK) return 2;
    if (lxb_html_encoding_determine(&em, data, data + len) != LXB_STATUS_OK) return 2;
    const lxb_encoding_data_t *found = NULL;
    for (size_t i = 0; i < lxb_html_encoding_meta_length(&em) && found == NULL; i++) {
        lxb_html_encoding_entry_t *e = lxb_html_encoding_meta_entry(&em, i);
        found = lxb_encoding_data_prescan_validate(e->name, (size_t) (e->end - e->name));
    }
    lit(out, found != NULL ? (const char *) found->name : "windows-1252");
    lxb_html_encoding_destroy(&em, false);
    return 0;
}

int main(void) {
    uint32_t size;
    while (fread(&size, 4, 1, stdin) == 1) {
        unsigned char *f = malloc(size + 1);
        if (fread(f, 1, size, stdin) != size) return 1;
        size_t n = f[3] | (f[4] << 8);
        char *arg = strndup((char *) f + 5, n);
        const lxb_char_t *input = f + 5 + n;
        size_t len = size - 5 - n;
        buf_t out = {0};
        int status = 2;
        switch (f[0]) {
        case 1: status = tree(&out, "", f[1], input, len); break;
        case 2: status = tree(&out, arg, f[1], input, len); break;
        case 3: status = tokens(&out, f[2], arg, input, len); break;
        case 4: status = encoding(&out, input, len); break;
        }
        if (status) { out.n = 0; lit(&out, status == 1 ? "unknown context element" : "parse failed"); }
        uint32_t reply = (uint32_t) out.n + 1;
        unsigned char code = (unsigned char) status;
        fwrite(&reply, 4, 1, stdout);
        fwrite(&code, 1, 1, stdout);
        if (out.n) fwrite(out.p, 1, out.n, stdout);
        fflush(stdout);
        free(out.p);
        free(arg);
        free(f);
    }
    return 0;
}
