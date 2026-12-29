Reconstruire le moteur : `GOOS=js GOARCH=wasm go build -trimpath -ldflags "-s -w" -o ../moteur.wasm ./page`
`wasm_exec.js` doit venir de la même version de Go.
