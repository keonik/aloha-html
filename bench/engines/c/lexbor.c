/* Same protocol as bench/engines/marrow/main.blood, for lexbor. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

#include <lexbor/css/css.h>
#include <lexbor/html/html.h>
#include <lexbor/html/serialize.h>
#include <lexbor/selectors/selectors.h>

#include "selectors.h"

#define CHECK(x) do { if (!(x)) { fprintf(stderr, "lexbor failed: %s\n", #x); exit(1); } } while (0)

static uint64_t now_ns(void)
{
    struct timespec t;
    clock_gettime(CLOCK_MONOTONIC, &t);
    return (uint64_t) t.tv_sec * 1000000000u + (uint64_t) t.tv_nsec;
}

static lxb_html_document_t *parse(const lxb_char_t *html, size_t len)
{
    lxb_html_document_t *doc = lxb_html_document_create();
    CHECK(doc != NULL);
    CHECK(lxb_html_document_parse(doc, html, len) == LXB_STATUS_OK);
    return doc;
}

static lxb_status_t found(lxb_dom_node_t *node, lxb_css_selector_specificity_t spec, void *ctx)
{
    (void) node; (void) spec;
    (*(size_t *) ctx)++;
    return LXB_STATUS_OK;
}

static lxb_status_t emit(const lxb_char_t *data, size_t len, void *ctx)
{
    (void) ctx;
    fwrite(data, 1, len, stdout);
    return LXB_STATUS_OK;
}

int main(int argc, char **argv)
{
    CHECK(argc >= 3);
    const char *cmd = argv[1];
    FILE *f = fopen(argv[2], "rb");
    CHECK(f != NULL);
    fseek(f, 0, SEEK_END);
    size_t len = (size_t) ftell(f);
    fseek(f, 0, SEEK_SET);
    lxb_char_t *html = malloc(len + 1);
    CHECK(fread(html, 1, len, f) == len);
    fclose(f);
    size_t n = argc > 3 ? strtoull(argv[3], NULL, 10) : 0;
    uint64_t *times = malloc((n + 1) * sizeof(*times));

    if (strcmp(cmd, "parse") == 0) {
        for (size_t i = 0; i < n; i++) {
            uint64_t start = now_ns();
            lxb_html_document_destroy(parse(html, len));
            times[i] = now_ns() - start;
        }
        for (size_t i = 0; i < n; i++) printf("%llu\n", (unsigned long long) times[i]);
        return 0;
    }
    lxb_html_document_t *doc = parse(html, len);
    if (strcmp(cmd, "dump") == 0) {
        CHECK(lxb_html_serialize_deep_cb(lxb_dom_interface_node(doc), emit, NULL) == LXB_STATUS_OK);
        return 0;
    }

    lxb_css_parser_t *parser = lxb_css_parser_create();
    CHECK(lxb_css_parser_init(parser, NULL) == LXB_STATUS_OK);
    lxb_selectors_t *selectors = lxb_selectors_create();
    CHECK(lxb_selectors_init(selectors) == LXB_STATUS_OK);
    lxb_selectors_opt_set(selectors, LXB_SELECTORS_OPT_MATCH_FIRST);
    lxb_css_selector_list_t *lists[SELECTOR_COUNT];
    for (int i = 0; i < SELECTOR_COUNT; i++) {
        lists[i] = lxb_css_selectors_parse(parser, (const lxb_char_t *) SELECTORS[i], strlen(SELECTORS[i]));
        CHECK(parser->status == LXB_STATUS_OK);
    }
    int counts = strcmp(cmd, "counts") == 0;
    size_t check = 0;
    if (counts) n = 1;
    for (size_t r = 0; r < n; r++) {
        uint64_t start = now_ns();
        check = 0;
        for (int i = 0; i < SELECTOR_COUNT; i++) {
            size_t hits = 0;
            CHECK(lxb_selectors_find(selectors, lxb_dom_interface_node(doc), lists[i], found, &hits) == LXB_STATUS_OK);
            check += hits;
            if (counts) printf("%zu%s", hits, i + 1 < SELECTOR_COUNT ? " " : "\n");
        }
        if (!counts) printf("%llu\n", (unsigned long long) (now_ns() - start));
    }
    if (!counts) printf("check %zu\n", check);
    return 0;
}
