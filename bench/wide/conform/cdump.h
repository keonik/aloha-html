#include <stdio.h>
#include <stdlib.h>

static void dump(const char *html, size_t len);

static int first = 1;

static void line(int depth)
{
    if (!first) putchar('\n');
    first = 0;
    printf("| %*s", depth * 2, "");
}

int main(int argc, char **argv)
{
    if (argc != 2) return 2;
    for (int i = 0;; i++) {
        char path[4096];
        snprintf(path, sizeof path, "%s/%d.html", argv[1], i);
        FILE *f = fopen(path, "rb");
        if (!f) break;
        fseek(f, 0, SEEK_END);
        size_t len = (size_t) ftell(f);
        fseek(f, 0, SEEK_SET);
        char *html = malloc(len + 1);
        if (fread(html, 1, len, f) != len) return 1;
        html[len] = 0;
        fclose(f);
        if (i) fputs("\x01\x02NEXT\x02\x01", stdout);
        first = 1;
        dump(html, len);
        fflush(stdout);
        free(html);
    }
    return 0;
}
