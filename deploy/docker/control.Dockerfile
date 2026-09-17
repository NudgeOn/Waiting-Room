# SPDX-License-Identifier: Apache-2.0
# Build the static Linux binary and UI locally with scripts/local-beta.mjs build.
# No shell/package manager or secret files are included in the image.
FROM scratch
# Numeric COPY modes also apply to implicit parent directories; keep traversal.
COPY --chmod=0555 build/local-control/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY --chmod=0555 build/local-control/wr-control /wr-control
COPY --chmod=0555 build/local-control/wr-node /wr-node
# Keep public UI readable even when the operator builds with umask 077.
COPY --chmod=0555 build/admin-ui /ui
USER 65532:65532
ENTRYPOINT ["/wr-control"]
CMD ["serve"]
