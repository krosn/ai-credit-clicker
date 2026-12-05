#!/usr/bin/env sh
# Throwaway dev CA + localhost cert for the spike (task 0004 will replace this).
set -e
cd "$(dirname "$0")" && mkdir -p certs && cd certs
openssl req -x509 -newkey rsa:2048 -nodes -keyout ca.key -out ca.crt -days 30 -subj "/CN=AI Credit Clicker Spike CA"
openssl req -newkey rsa:2048 -nodes -keyout localhost.key -out localhost.csr -subj "/CN=localhost"
printf "subjectAltName=DNS:localhost,IP:127.0.0.1\nbasicConstraints=CA:FALSE\nextendedKeyUsage=serverAuth\n" > ext.cnf
openssl x509 -req -in localhost.csr -CA ca.crt -CAkey ca.key -CAcreateserial -out localhost.crt -days 30 -extfile ext.cnf
echo "Done. Point NODE_EXTRA_CA_CERTS at $(pwd)/ca.crt"
