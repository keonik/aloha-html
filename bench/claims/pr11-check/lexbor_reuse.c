#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#include <lexbor/css/css.h>
#include <lexbor/html/html.h>
#include <lexbor/selectors/selectors.h>

#define CHECK(x) do { if (!(x)) { fprintf(stderr, "lexbor failed: %s\n", #x); exit(1); } } while (0)

typedef struct { char **at; size_t len, cap; } list_t;
typedef struct { long long count, bytes; } tally_t;

static lxb_selectors_t *selectors;
static lxb_css_selector_list_t *q_links, *q_rows, *q_five[5];

static uint64_t now_ns(void)
{
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return (uint64_t) t.tv_sec * 1000000000u + (uint64_t) t.tv_nsec;
}

static void push(list_t *l, const lxb_char_t *data, size_t len)
{
    if (l->len == l->cap) {
        l->cap = l->cap ? l->cap * 2 : 16;
        l->at = realloc(l->at, l->cap * sizeof(*l->at));
        CHECK(l->at != NULL);
    }
    char *copy = malloc(len + 1);
    CHECK(copy != NULL);
    if (len) memcpy(copy, data, len);
    copy[len] = 0;
    l->at[l->len++] = copy;
}

static void drop(list_t *l)
{
    for (size_t i = 0; i < l->len; i++) free(l->at[i]);
    free(l->at);
}

static void push_text(list_t *l, tally_t *t, lxb_dom_node_t *node)
{
    size_t len = 0;
    lxb_char_t *text = lxb_dom_node_text_content(node, &len);
    push(l, text, len);
    t->bytes += (long long) len;
    if (text != NULL) lxb_dom_document_destroy_text(node->owner_document, text);
}

static void push_attr(list_t *l, tally_t *t, lxb_dom_node_t *node, const char *name)
{
    size_t len = 0;
    const lxb_char_t *value = lxb_dom_element_get_attribute(lxb_dom_interface_element(node),
                                                            (const lxb_char_t *) name, strlen(name), &len);
    push(l, value, value ? len : 0);
    t->bytes += (long long) (value ? len : 0);
}

typedef struct { list_t *list; tally_t *tally; int which; } ctx_t;

static void find(lxb_dom_node_t *root, lxb_css_selector_list_t *q, lxb_selectors_cb_f cb, void *ctx)
{
    CHECK(lxb_selectors_find(selectors, root, q, cb, ctx) == LXB_STATUS_OK);
}

static lxb_status_t on_link(lxb_dom_node_t *node, lxb_css_selector_specificity_t spec, void *p)
{
    (void) spec;
    ctx_t *c = p;
    push_attr(c->list, c->tally, node, "href");
    return LXB_STATUS_OK;
}

static lxb_status_t on_row(lxb_dom_node_t *tr, lxb_css_selector_specificity_t spec, void *p)
{
    (void) spec;
    ctx_t *c = p;
    list_t row = {0};
    for (lxb_dom_node_t *cell = tr->first_child; cell != NULL; cell = cell->next) {
        if (cell->type == LXB_DOM_NODE_TYPE_ELEMENT && (cell->local_name == LXB_TAG_TD || cell->local_name == LXB_TAG_TH)) {
            push_text(&row, c->tally, cell);
            c->tally->count++;
        }
    }
    drop(&row);
    return LXB_STATUS_OK;
}

static lxb_status_t on_hit(lxb_dom_node_t *node, lxb_css_selector_specificity_t spec, void *p)
{
    (void) spec;
    ctx_t *c = p;
    if (c->which == 1) push_attr(c->list, c->tally, node, "content");
    else if (c->which == 3) push_attr(c->list, c->tally, node, "src");
    else push_text(c->list, c->tally, node);
    c->tally->count++;
    return LXB_STATUS_OK;
}

static tally_t work(lxb_html_document_t *doc, const char *what)
{
    lxb_dom_node_t *root = lxb_dom_interface_node(doc);
    tally_t t = {0, 0};
    list_t list = {0};
    ctx_t ctx = {&list, &t, 0};
    if (strcmp(what, "links") == 0) {
        find(root, q_links, on_link, &ctx);
        t.count = (long long) list.len;
    } else if (strcmp(what, "tables") == 0) {
        find(root, q_rows, on_row, &ctx);
    } else if (strcmp(what, "select") == 0) {
        for (ctx.which = 0; ctx.which < 5; ctx.which++) find(root, q_five[ctx.which], on_hit, &ctx);
    }
    drop(&list);
    return t;
}

static lxb_html_document_t *parse(const lxb_char_t *html, size_t len)
{
    lxb_html_document_t *doc = lxb_html_document_create();
    CHECK(doc != NULL);
    CHECK(lxb_html_document_parse(doc, html, len) == LXB_STATUS_OK);
    return doc;
}

typedef struct { lxb_char_t *data; size_t len; } page_t;

static page_t read_page(const char *path)
{
    FILE *f = fopen(path, "rb");
    CHECK(f != NULL);
    fseek(f, 0, SEEK_END);
    page_t p = {0, (size_t) ftell(f)};
    fseek(f, 0, SEEK_SET);
    p.data = malloc(p.len + 1);
    CHECK(p.data != NULL && fread(p.data, 1, p.len, f) == p.len);
    fclose(f);
    return p;
}

static void queries(void)
{
    static const char *css[7] = {"a[href]", "table tr", "title", "meta[property^=\"og:\"]", "h1, h2, h3", "img[src]",
                                 "script[type=\"application/ld+json\"]"};
    lxb_css_parser_t *parser = lxb_css_parser_create();
    CHECK(lxb_css_parser_init(parser, NULL) == LXB_STATUS_OK);
    selectors = lxb_selectors_create();
    CHECK(lxb_selectors_init(selectors) == LXB_STATUS_OK);
    lxb_selectors_opt_set(selectors, LXB_SELECTORS_OPT_MATCH_FIRST);
    for (int i = 0; i < 7; i++) {
        lxb_css_selector_list_t *q = lxb_css_selectors_parse(parser, (const lxb_char_t *) css[i], strlen(css[i]));
        CHECK(parser->status == LXB_STATUS_OK);
        if (i == 0) q_links = q;
        else if (i == 1) q_rows = q;
        else q_five[i - 2] = q;
    }
}

int main(int argc, char **argv)
{
    CHECK(argc >= 4);
    const char *mode = argv[1];
    queries();

    if (strcmp(mode, "once") == 0) {
        page_t p = read_page(argv[2]);
        uint64_t start = now_ns();
        lxb_html_document_t *doc = parse(p.data, p.len);
        uint64_t parsed = now_ns();
        tally_t t = work(doc, argv[3]);
        uint64_t done = now_ns();
        printf("t 0 %llu %llu %lld\n", (unsigned long long) (parsed - start), (unsigned long long) (done - parsed), t.count);
        return 0;
    }

    CHECK(argc >= 5);
    list_t names = {0};
    FILE *f = fopen(argv[2], "r");
    CHECK(f != NULL);
    char line[4096];
    while (fgets(line, sizeof(line), f) != NULL) push(&names, (const lxb_char_t *) line, strcspn(line, "\n"));
    fclose(f);
    page_t *pages = malloc(names.len * sizeof(*pages));
    for (size_t i = 0; i < names.len; i++) pages[i] = read_page(names.at[i]);
    size_t warm = strtoull(argv[3], NULL, 10), timed = strtoull(argv[4], NULL, 10);

    for (size_t pass = 0; pass < warm + timed; pass++) {
        const char *tag = pass < warm ? "w" : "t";
        for (size_t i = 0; i < names.len; i++) {
            if (strcmp(mode, "parse") == 0) {
                static lxb_html_document_t *reused = NULL;
                if (reused == NULL) { reused = lxb_html_document_create(); CHECK(reused != NULL); }
                uint64_t start = now_ns();
                lxb_html_document_clean(reused);
                CHECK(lxb_html_document_parse(reused, pages[i].data, pages[i].len) == LXB_STATUS_OK);
                printf("%s %zu %llu\n", tag, i, (unsigned long long) (now_ns() - start));
            } else {
                uint64_t t0 = now_ns();
                lxb_html_document_t *doc = parse(pages[i].data, pages[i].len);
                uint64_t t1 = now_ns();
                tally_t a = work(doc, "links");
                uint64_t t2 = now_ns();
                tally_t b = work(doc, "tables");
                uint64_t t3 = now_ns();
                tally_t c = work(doc, "select");
                uint64_t t4 = now_ns();
                lxb_html_document_destroy(doc);
                printf("%s %zu %llu %llu %llu %llu %lld %lld %lld %lld %lld %lld\n", tag, i,
                       (unsigned long long) (t1 - t0), (unsigned long long) (t2 - t1), (unsigned long long) (t3 - t2),
                       (unsigned long long) (t4 - t3), a.count, a.bytes, b.count, b.bytes, c.count, c.bytes);
            }
            fflush(stdout);
        }
    }
    return 0;
}
