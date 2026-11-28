#!/usr/bin/env python3
"""Gancho do Claude Code (PostToolUse em Edit/Write/MultiEdit).

Depois de cada edição em public/js/*.js:
1. `node --check` no arquivo editado (erro de sintaxe);
2. os testes rápidos de regra (cálculo da folha, contracheque, escala 5x2, escala do Rei, férias) — ~1 s.
Os testes de tela (conferir-abas, e2e) ficam para o `npm test` / `/publicar-rh`.
Se algo falhar, devolve o erro ao Claude (código 2) para ele corrigir antes de seguir.
"""
import json
import os
import subprocess
import sys

TESTES_RAPIDOS = [
    "tests/calc.test.js",
    "tests/payslip.test.js",
    "tests/escala5x2.test.js",
    "tests/escalaRei.test.js",
    "tests/ferias.test.js",
]


def main():
    try:
        dados = json.load(sys.stdin)
    except Exception:
        return 0
    caminho = (dados.get("tool_input") or {}).get("file_path", "") or ""
    if not (caminho.endswith(".js") and "/public/js/" in caminho):
        return 0

    r = subprocess.run(["node", "--check", caminho], capture_output=True, text=True)
    if r.returncode:
        print(f"ERRO de JavaScript em {caminho}:\n{r.stderr[-1500:]}", file=sys.stderr)
        return 2

    raiz = os.environ.get("CLAUDE_PROJECT_DIR") or caminho.split("/public/js/")[0]
    testes = [t for t in TESTES_RAPIDOS if os.path.exists(os.path.join(raiz, t))]
    if not testes:
        return 0
    r = subprocess.run(["node", "--test", *testes], cwd=raiz, capture_output=True, text=True, timeout=90)
    if r.returncode:
        saida = (r.stdout + r.stderr)
        falhas = [l for l in saida.splitlines() if l.lstrip().startswith("not ok") or "Error" in l or "expected" in l or "actual" in l]
        resumo = "\n".join(falhas[:40]) or saida[-2000:]
        print(f"Testes de regra quebraram depois de editar {os.path.basename(caminho)}:\n{resumo}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
