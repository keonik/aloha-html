#!/bin/sh
limit="${FIBRIN_MAX_LOAD:-8}"
while [ "$(sysctl -n vm.loadavg | awk -v l="$limit" '{print ($2 > l)}')" = 1 ]; do
    echo "load $(sysctl -n vm.loadavg) is over $limit, waiting" >&2
    sleep 30
done
