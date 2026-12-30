#include <lexbor/html/html.h>
#include "cbench.h"

static lxb_html_document_t *parse(const char *html, size_t len)
{
    lxb_html_document_t *doc = lxb_html_document_create();
    if (!doc || lxb_html_document_parse(doc, (const lxb_char_t *) html, len) != LXB_STATUS_OK) exit(1);
    return doc;
}

static void parse_free(const char *html, size_t len) { lxb_html_document_destroy(parse(html, len)); }

static size_t walk(lxb_dom_node_t *n)
{
    size_t c = n->type == LXB_DOM_NODE_TYPE_ELEMENT;
    for (lxb_dom_node_t *k = n->first_child; k; k = k->next) c += walk(k);
    return c;
}

static size_t count(const char *html, size_t len)
{
    return walk(lxb_dom_interface_node(parse(html, len)));
}
