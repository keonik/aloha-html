#include <ctype.h>
#include <string.h>
#include "gumbo.h"
#include "cdump.h"

static int by_name(const void *a, const void *b)
{
    const GumboAttribute *x = *(GumboAttribute *const *) a, *y = *(GumboAttribute *const *) b;
    return strcmp(x->name, y->name);
}

static void walk(const GumboNode *n, int d)
{
    if (n->type == GUMBO_NODE_TEXT || n->type == GUMBO_NODE_WHITESPACE || n->type == GUMBO_NODE_CDATA) {
        line(d);
        printf("\"%s\"", n->v.text.text);
    } else if (n->type == GUMBO_NODE_COMMENT) {
        line(d);
        printf("<!-- %s -->", n->v.text.text);
    } else if (n->type == GUMBO_NODE_ELEMENT || n->type == GUMBO_NODE_TEMPLATE) {
        const GumboElement *e = &n->v.element;
        const char *prefix = e->tag_namespace == GUMBO_NAMESPACE_SVG ? "svg " : e->tag_namespace == GUMBO_NAMESPACE_MATHML ? "math " : "";
        line(d);
        GumboStringPiece raw = e->original_tag;
        const char *svg = NULL;
        if (e->tag_namespace == GUMBO_NAMESPACE_SVG && raw.length >= 2 && raw.data[0] == '<' && raw.data[1] != '/') {
            gumbo_tag_from_original_text(&raw);
            svg = gumbo_normalize_svg_tagname(&raw);
        }
        if (svg) printf("<%s%s>", prefix, svg);
        else if (e->tag != GUMBO_TAG_UNKNOWN) printf("<%s%s>", prefix, gumbo_normalized_tagname(e->tag));
        else {
            if (raw.length >= 2 && raw.data[0] == '<') gumbo_tag_from_original_text(&raw);
            printf("<%s", prefix);
            for (size_t i = 0; i < raw.length; i++) putchar(tolower((unsigned char) raw.data[i]));
            putchar('>');
        }
        qsort(e->attributes.data, e->attributes.length, sizeof(void *), by_name);
        for (unsigned i = 0; i < e->attributes.length; i++) {
            const GumboAttribute *a = e->attributes.data[i];
            const char *ns = a->attr_namespace == GUMBO_ATTR_NAMESPACE_XLINK ? "xlink " : a->attr_namespace == GUMBO_ATTR_NAMESPACE_XML ? "xml " : a->attr_namespace == GUMBO_ATTR_NAMESPACE_XMLNS && strcmp(a->name, "xmlns") ? "xmlns " : "";
            line(d + 1);
            printf("%s%s=\"%s\"", ns, a->name, a->value);
        }
        if (n->type == GUMBO_NODE_TEMPLATE) {
            line(d + 1);
            fputs("content", stdout);
            d++;
        }
        for (unsigned i = 0; i < e->children.length; i++) walk(e->children.data[i], d + 1);
    }
}

static void dump(const char *html, size_t len)
{
    GumboOutput *out = gumbo_parse_with_options(&kGumboDefaultOptions, html, len);
    const GumboDocument *doc = &out->document->v.document;
    if (doc->has_doctype) {
        line(0);
        printf("<!DOCTYPE %s", doc->name);
        if (doc->public_identifier[0] || doc->system_identifier[0]) printf(" \"%s\" \"%s\"", doc->public_identifier, doc->system_identifier);
        putchar('>');
    }
    for (unsigned i = 0; i < doc->children.length; i++) walk(doc->children.data[i], 0);
    gumbo_destroy_output(&kGumboDefaultOptions, out);
}
