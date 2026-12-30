#include <string.h>
#include <lexbor/html/html.h>
#include <lexbor/dom/interfaces/character_data.h>
#include <lexbor/dom/interfaces/document_type.h>
#include "cdump.h"

static int by_name(const void *a, const void *b)
{
    size_t n;
    const lxb_char_t *x = lxb_dom_attr_qualified_name(*(lxb_dom_attr_t *const *) a, &n);
    const lxb_char_t *y = lxb_dom_attr_qualified_name(*(lxb_dom_attr_t *const *) b, &n);
    return strcmp((const char *) x, (const char *) y);
}

static void walk(lxb_dom_node_t *n, int d)
{
    size_t len;
    if (n->type == LXB_DOM_NODE_TYPE_TEXT || n->type == LXB_DOM_NODE_TYPE_COMMENT) {
        lxb_dom_character_data_t *c = lxb_dom_interface_character_data(n);
        line(d);
        fputs(n->type == LXB_DOM_NODE_TYPE_TEXT ? "\"" : "<!-- ", stdout);
        fwrite(c->data.data, 1, c->data.length, stdout);
        fputs(n->type == LXB_DOM_NODE_TYPE_TEXT ? "\"" : " -->", stdout);
    } else if (n->type == LXB_DOM_NODE_TYPE_DOCUMENT_TYPE) {
        lxb_dom_document_type_t *t = lxb_dom_interface_document_type(n);
        size_t pl, sl;
        const lxb_char_t *name = lxb_dom_document_type_name(t, &len);
        const lxb_char_t *p = lxb_dom_document_type_public_id(t, &pl);
        const lxb_char_t *s = lxb_dom_document_type_system_id(t, &sl);
        line(d);
        printf("<!DOCTYPE %.*s", (int) len, name ? (const char *) name : "");
        if (pl || sl) printf(" \"%.*s\" \"%.*s\"", (int) pl, pl ? (const char *) p : "", (int) sl, sl ? (const char *) s : "");
        putchar('>');
    } else if (n->type == LXB_DOM_NODE_TYPE_ELEMENT) {
        lxb_dom_element_t *e = lxb_dom_interface_element(n);
        const char *prefix = n->ns == LXB_NS_SVG ? "svg " : n->ns == LXB_NS_MATH ? "math " : "";
        const lxb_char_t *name = lxb_dom_element_qualified_name(e, &len);
        line(d);
        printf("<%s%.*s>", prefix, (int) len, (const char *) name);
        lxb_dom_attr_t *attrs[512];
        int count = 0;
        for (lxb_dom_attr_t *a = lxb_dom_element_first_attribute(e); a && count < 512; a = lxb_dom_element_next_attribute(a)) attrs[count++] = a;
        qsort(attrs, (size_t) count, sizeof *attrs, by_name);
        for (int i = 0; i < count; i++) {
            const lxb_char_t *k = lxb_dom_attr_qualified_name(attrs[i], &len);
            line(d + 1);
            const char *colon = attrs[i]->node.ns != LXB_NS_HTML ? memchr(k, ':', len) : NULL;
            if (colon) printf("%.*s %.*s=\"", (int) (colon - (const char *) k), k, (int) (len - (colon + 1 - (const char *) k)), colon + 1);
            else printf("%.*s=\"", (int) len, k);
            const lxb_char_t *v = lxb_dom_attr_value(attrs[i], &len);
            if (v) fwrite(v, 1, len, stdout);
            putchar('"');
        }
        if (n->local_name == LXB_TAG_TEMPLATE && n->ns == LXB_NS_HTML) {
            line(d + 1);
            fputs("content", stdout);
            lxb_html_template_element_t *t = lxb_html_interface_template(n);
            for (lxb_dom_node_t *c = t->content->node.first_child; c; c = c->next) walk(c, d + 2);
        } else {
            for (lxb_dom_node_t *c = n->first_child; c; c = c->next) walk(c, d + 1);
        }
    }
}

static void dump(const char *html, size_t len)
{
    lxb_html_document_t *doc = lxb_html_document_create();
    lxb_html_document_parse(doc, (const lxb_char_t *) html, len);
    for (lxb_dom_node_t *c = lxb_dom_interface_node(doc)->first_child; c; c = c->next) walk(c, 0);
    lxb_html_document_destroy(doc);
}
