#include "gumbo.h"
#include "cbench.h"

static GumboOutput *parse(const char *html, size_t len, GumboOptions *o)
{
    *o = kGumboDefaultOptions;
    o->max_errors = 0;
    GumboOutput *out = gumbo_parse_with_options(o, html, len);
    if (!out) exit(1);
    return out;
}

static void parse_free(const char *html, size_t len)
{
    GumboOptions o;
    GumboOutput *out = parse(html, len, &o);
    gumbo_destroy_output(&o, out);
}

static size_t walk(const GumboNode *n)
{
    if (n->type != GUMBO_NODE_ELEMENT && n->type != GUMBO_NODE_TEMPLATE) return 0;
    size_t c = 1;
    for (unsigned i = 0; i < n->v.element.children.length; i++) c += walk(n->v.element.children.data[i]);
    return c;
}

static size_t count(const char *html, size_t len)
{
    GumboOptions o;
    return walk(parse(html, len, &o)->root);
}
