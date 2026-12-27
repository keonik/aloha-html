/* A Node-API addon over the same Blood exports as parser.wasm, to measure what WebAssembly costs.
 * "Pointers" are offsets into one ArrayBuffer that JavaScript owns, so ../src/core.js runs on
 * either backend unchanged. An experiment: offsets are not bounds checked, so do not ship it. */
#include <node_api.h>
#include <stdint.h>
#include "mjs.h"

static uint8_t *base;

#define ARGS(n)                                              \
    size_t argc = n;                                         \
    napi_value v[n];                                         \
    napi_get_cb_info(env, info, &argc, v, NULL, NULL)

static uint32_t u32(napi_env env, napi_value v) {
    uint32_t out = 0;
    napi_get_value_uint32(env, v, &out);
    return out;
}
static uint64_t u64(napi_env env, napi_value v) {
    uint64_t out = 0;
    bool lossless;
    napi_get_value_bigint_uint64(env, v, &out, &lossless);
    return out;
}
static napi_value num(napi_env env, uint32_t x) {
    napi_value out;
    napi_create_uint32(env, x, &out);
    return out;
}
static napi_value big(napi_env env, uint64_t x) {
    napi_value out;
    napi_create_bigint_uint64(env, x, &out);
    return out;
}
#define P8(i) (base + u32(env, v[i]))
#define P32(i) ((uint32_t *)(base + u32(env, v[i])))
#define H(i) u64(env, v[i])
#define U(i) u32(env, v[i])
#define F(name, n, expr)                                           \
    static napi_value js_##name(napi_env env, napi_callback_info info) { \
        ARGS(n);                                                   \
        return expr;                                               \
    }

F(set_arena, 1, (napi_get_arraybuffer_info(env, v[0], (void **)&base, &(size_t){0}), num(env, 0)))
F(parse_str, 4, big(env, mjs_parse_str(P8(0), U(1), U(2), H(3))))
F(parse_bytes, 4, big(env, mjs_parse_bytes(P8(0), U(1), U(2), H(3))))
F(free, 1, num(env, mjs_free(H(0))))
F(table, 3, num(env, mjs_table(H(0), P32(1), U(2))))
F(table_copy, 11, num(env, mjs_table_copy(H(0), P32(1), U(2), P32(3), U(4), P8(5), U(6), P8(7), U(8), P8(9), U(10))))
F(select, 4, num(env, mjs_select(H(0), P8(1), U(2), U(3))))
F(found, 3, num(env, mjs_found(H(0), P32(1), U(2))))
F(html, 3, num(env, mjs_html(H(0), U(1), U(2))))
F(html_copy, 3, num(env, mjs_html_copy(H(0), P8(1), U(2))))

static napi_value init(napi_env env, napi_value exports) {
    blood_thread_enter();
#define ADD(name, fn)                                                      \
    do {                                                                   \
        napi_value f;                                                      \
        napi_create_function(env, name, NAPI_AUTO_LENGTH, fn, NULL, &f);   \
        napi_set_named_property(env, exports, name, f);                    \
    } while (0)
    ADD("set_arena", js_set_arena);
    ADD("mjs_parse_str", js_parse_str);
    ADD("mjs_parse_bytes", js_parse_bytes);
    ADD("mjs_free", js_free);
    ADD("mjs_table", js_table);
    ADD("mjs_table_copy", js_table_copy);
    ADD("mjs_select", js_select);
    ADD("mjs_found", js_found);
    ADD("mjs_html", js_html);
    ADD("mjs_html_copy", js_html_copy);
    return exports;
}
NAPI_MODULE(NODE_GYP_MODULE_NAME, init)
