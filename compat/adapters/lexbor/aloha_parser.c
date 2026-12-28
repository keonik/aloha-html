#include <stdlib.h>
#include <string.h>

#include "aloha.h"
#include "lexbor/dom/dom.h"
#include "lexbor/html/interfaces/template_element.h"

lxb_status_t
lxb_dom_element_qualified_name_set(lxb_dom_element_t *element, const lxb_char_t *prefix, size_t prefix_len,
                                   const lxb_char_t *lname, size_t lname_len);
lxb_status_t
lxb_dom_attr_set_name_ns(lxb_dom_attr_t *attr, const lxb_char_t *link, size_t link_length,
                         const lxb_char_t *name, size_t name_length, bool to_lowercase);
lxb_dom_attr_data_t *
lxb_dom_attr_qualified_name_append(lexbor_hash_t *hash, const lxb_char_t *name, size_t length);

typedef struct {
    lxb_char_t *data;
    size_t length, size;
} aloha_buffer_t;

static lxb_status_t
aloha_collect(lxb_html_parser_t *parser, const lxb_char_t *html, size_t size)
{
    aloha_buffer_t *b = parser->aloha;
    if (b == NULL) {
        b = parser->aloha = calloc(1, sizeof(*b));
        if (b == NULL) return LXB_STATUS_ERROR_MEMORY_ALLOCATION;
    }
    if (b->length + size > b->size) {
        b->size = (b->length + size) * 2 + 64;
        b->data = realloc(b->data, b->size);
    }
    if (size != 0) memcpy(b->data + b->length, html, size);
    b->length += size;
    return LXB_STATUS_OK;
}

static void
aloha_drop(lxb_html_parser_t *parser)
{
    aloha_buffer_t *b = parser->aloha;
    if (b == NULL) return;
    free(b->data);
    free(b);
    parser->aloha = NULL;
}

typedef struct {
    const unsigned char *p;
} aloha_reader_t;

static unsigned aloha_u8(aloha_reader_t *r) { return *r->p++; }
static uint32_t aloha_u32(aloha_reader_t *r)
{
    uint32_t v;
    memcpy(&v, r->p, 4);
    r->p += 4;
    return v;
}
static const lxb_char_t *aloha_str(aloha_reader_t *r, size_t *n)
{
    *n = aloha_u32(r);
    r->p += *n;
    return r->p - *n;
}

static const char *aloha_ns[] = {"http://www.w3.org/1999/xhtml", "http://www.w3.org/2000/svg",
                                  "http://www.w3.org/1998/Math/MathML"};
static const char *aloha_attr_ns[] = {"", "http://www.w3.org/1999/xlink",
                                       "http://www.w3.org/XML/1998/namespace", "http://www.w3.org/2000/xmlns/"};

static void
aloha_build(lxb_dom_document_t *doc, lxb_dom_node_t *parent, aloha_reader_t *r)
{
    size_t n, m, k;
    const lxb_char_t *s, *t, *u;
    for (;;) {
        lxb_dom_node_t *node = NULL;
        switch (aloha_u8(r)) {
        case 0:
            return;
        case 1: {
            unsigned ns = aloha_u8(r);
            s = aloha_str(r, &n);
            lxb_dom_element_t *el = lxb_dom_element_create(doc, s, n, (const lxb_char_t *) aloha_ns[ns],
                                                           strlen(aloha_ns[ns]), NULL, 0, NULL, 0, false);
            if (el == NULL) abort();
            for (size_t i = 0; i < n; i++) {
                if (s[i] >= 'A' && s[i] <= 'Z') {
                    lxb_dom_element_qualified_name_set(el, NULL, 0, s, n);
                    break;
                }
            }
            uint32_t count = aloha_u32(r);
            for (uint32_t i = 0; i < count; i++) {
                unsigned attr_ns = aloha_u8(r);
                t = aloha_str(r, &m);
                u = aloha_str(r, &k);
                lxb_dom_attr_t *attr = lxb_dom_attr_interface_create(doc);
                if (attr_ns != 0) {
                    lxb_dom_attr_set_name_ns(attr, (const lxb_char_t *) aloha_attr_ns[attr_ns],
                                             strlen(aloha_attr_ns[attr_ns]), t, m, false);
                } else {
                    attr->node.ns = el->node.ns;
                    lxb_dom_attr_set_name(attr, t, m, false);
                }
                lxb_dom_attr_set_value(attr, u, k);
                lxb_dom_element_attr_append(el, attr);
            }
            node = lxb_dom_interface_node(el);
            if (aloha_u8(r)) {
                aloha_build(doc, &lxb_html_interface_template(el)->content->node, r);
            }
            aloha_build(doc, node, r);
            break;
        }
        case 2:
            s = aloha_str(r, &n);
            node = lxb_dom_interface_node(lxb_dom_document_create_text_node(doc, s, n));
            break;
        case 3:
            s = aloha_str(r, &n);
            node = lxb_dom_interface_node(lxb_dom_document_create_comment(doc, s, n));
            break;
        case 4: {
            s = aloha_str(r, &n);
            t = aloha_str(r, &m);
            u = aloha_str(r, &k);
            lxb_dom_document_type_t *type = lxb_dom_document_type_interface_create(doc);
            type->name = n != 0 ? lxb_dom_attr_qualified_name_append(doc->attrs, s, n)->attr_id : 0;
            if (m != 0) lexbor_str_init_append(&type->public_id, doc->text, t, m);
            if (k != 0) lexbor_str_init_append(&type->system_id, doc->text, u, k);
            node = lxb_dom_interface_node(type);
            doc->doctype = type;
            break;
        }
        case 5: {
            s = aloha_str(r, &n);
            t = aloha_str(r, &m);
            node = lxb_dom_interface_node(lxb_dom_document_create_processing_instruction(doc, s, n, t, m));
            if (node == NULL) continue;
            break;
        }
        default:
            abort();
        }
        lxb_dom_node_insert_child(parent, node);
    }
}

static void
aloha_clear(lxb_dom_node_t *node)
{
    while (node->first_child != NULL) lxb_dom_node_remove(node->first_child);
}

static uint32_t
aloha_flags(bool scripting)
{
    return (scripting ? 1 : 0) | (getenv("ALOHA_MATCH") != NULL ? 4 | 8 : 0);
}

static void
aloha_emit(lxb_html_parser_t *parser, lxb_dom_document_t *doc, lxb_dom_node_t *parent,
            const char *context, bool scripting)
{
    aloha_buffer_t *b = parser->aloha;
    const lxb_char_t *data = b != NULL && b->data != NULL ? b->data : (const lxb_char_t *) "";
    size_t length = b != NULL ? b->length : 0;
    if (getenv("ALOHA_POISON") != NULL) {
        data = (const lxb_char_t *) "<x-poison></x-poison>";
        length = strlen((const char *) data);
    }
    uint64_t handle = context[0] == 0
        ? fb_parse(data, length, aloha_flags(scripting) | 2)
        : fb_parse_fragment(data, length, (const uint8_t *) context, strlen(context), aloha_flags(scripting));
    if (handle == 0) abort();
    size_t size = fb_len(handle);
    unsigned char *tree = malloc(size);
    fb_take(handle, tree, size);
    aloha_reader_t r = {tree};
    unsigned quirks = aloha_u8(&r);
    aloha_clear(parent);
    if (context[0] == 0) {
        doc->compat_mode = quirks == 2 ? LXB_DOM_DOCUMENT_CMODE_QUIRKS
            : quirks == 1 ? LXB_DOM_DOCUMENT_CMODE_LIMITED_QUIRKS : LXB_DOM_DOCUMENT_CMODE_NO_QUIRKS;
    }
    aloha_build(doc, parent, &r);
    free(tree);
    aloha_drop(parser);
}

lxb_status_t
lxb_html_parse_chunk_process(lxb_html_parser_t *parser, const lxb_char_t *html, size_t size)
{
    if (parser->state != LXB_HTML_PARSER_STATE_PROCESS) return LXB_STATUS_ERROR_WRONG_STAGE;
    return parser->status = aloha_collect(parser, html, size);
}

lxb_status_t
lxb_html_parse_chunk_end(lxb_html_parser_t *parser)
{
    if (parser->state != LXB_HTML_PARSER_STATE_PROCESS) return LXB_STATUS_ERROR_WRONG_STAGE;
    lxb_html_document_t *document = parser->tree->document;
    lxb_status_t status = lxb_html_parse_chunk_end__orig(parser);
    if (status != LXB_STATUS_OK) return status;
    lxb_dom_document_t *doc = lxb_dom_interface_document(document);
    aloha_emit(parser, doc, lxb_dom_interface_node(document), "", doc->scripting);
    document->head = NULL;
    document->body = NULL;
    for (lxb_dom_node_t *c = doc->node.first_child; c != NULL; c = c->next) {
        if (c->type != LXB_DOM_NODE_TYPE_ELEMENT) continue;
        doc->element = lxb_dom_interface_element(c);
        for (lxb_dom_node_t *k = c->first_child; k != NULL; k = k->next) {
            if (k->type != LXB_DOM_NODE_TYPE_ELEMENT || k->ns != LXB_NS_HTML) continue;
            if (k->local_name == LXB_TAG_HEAD) document->head = lxb_html_interface_head(k);
            if (k->local_name == LXB_TAG_BODY || k->local_name == LXB_TAG_FRAMESET) {
                document->body = lxb_html_interface_body(k);
            }
        }
    }
    return status;
}

lxb_status_t
lxb_html_parse_fragment_chunk_process(lxb_html_parser_t *parser, const lxb_char_t *html, size_t size)
{
    if (parser->state != LXB_HTML_PARSER_STATE_FRAGMENT_PROCESS) return LXB_STATUS_ERROR_WRONG_STAGE;
    return parser->status = aloha_collect(parser, html, size);
}

lxb_dom_node_t *
lxb_html_parse_fragment_chunk_end(lxb_html_parser_t *parser)
{
    if (parser->state != LXB_HTML_PARSER_STATE_FRAGMENT_PROCESS) {
        parser->status = LXB_STATUS_ERROR_WRONG_STAGE;
        return NULL;
    }
    char context[256];
    lxb_dom_element_t *element = lxb_dom_interface_element(parser->tree->fragment);
    size_t n = 0;
    const lxb_char_t *name = lxb_dom_element_qualified_name(element, &n);
    lxb_ns_id_t ns = element->node.ns;
    snprintf(context, sizeof context, "%s%.*s", ns == LXB_NS_SVG ? "svg " : ns == LXB_NS_MATH ? "math " : "",
             (int) n, name);
    if (ns == LXB_NS_SVG && n == 13 && memcmp(name, "foreignobject", 13) == 0) {
        memcpy(context, "svg foreignObject", sizeof "svg foreignObject");
    }
    bool scripting = parser->tree->document->dom_document.scripting;
    lxb_dom_node_t *root = lxb_html_parse_fragment_chunk_end__orig(parser);
    if (root == NULL) return NULL;
    aloha_emit(parser, root->owner_document, root, context, scripting);
    return root;
}
