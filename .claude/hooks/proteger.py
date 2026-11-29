#!/usr/bin/env python3
"""Gancho do Claude Code (PreToolUse em Edit/Write/MultiEdit/Bash).

- Bloqueia edição de dados reais e credenciais (dados-iniciais*.json, backups, token, chave do Firebase).
- Pede confirmação ao Marcelo antes de mexer em firestore.rules.rh (regra do CLAUDE.md).
- Antes de `git commit`, `git push` ou `git format-patch`: bloqueia se o que vai sair tiver dados reais,
  tokens do GitHub ou chave privada do Firebase.
"""
import json
import re
import subprocess
import sys

ARQ_PROIBIDOS = re.compile(
    r"(dados-iniciais[^/]*\.json|backup-rh-[^/]*\.json|token-github\.txt|credenciais-github|firebase-adminsdk[^/]*\.json)$"
)
# Contracheques, planilhas e exportações nunca vão para o GitHub (repositório público).
DADOS_ARQ = re.compile(r"\.(pdf|xlsx?|xlsm|csv|ods)$", re.I)
PERMITIDOS = ("public/vendor/", "tests/fixtures/")
SEGREDO = re.compile(
    r"(ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|gho_[A-Za-z0-9]{20,}|x-access-token:[^@\s]{8,}@"
    r"|-----BEGIN (RSA )?PRIVATE KEY-----|\"private_key\"\s*:)"
)


def bloquear(motivo):
    print(motivo, file=sys.stderr)
    return 2


def perguntar(motivo):
    print(json.dumps({"hookSpecificOutput": {"hookEventName": "PreToolUse", "permissionDecision": "ask", "permissionDecisionReason": motivo}}))
    return 0


def git(*args, cwd=None):
    r = subprocess.run(["git", *args], capture_output=True, text=True, cwd=cwd)
    return r.stdout if r.returncode == 0 else ""


def conferir_envio(comando, cwd):
    if re.search(r"\bgit\s+commit\b", comando):
        # o que já está no índice + o que `-a`/`add -A` no mesmo comando vai incluir
        nomes = git("diff", "--cached", "--name-only", cwd=cwd)
        if re.search(r"\badd\s+(-A|--all|\.)|\bcommit\b[^|;&]*\s-[a-zA-Z]*a", comando):
            nomes += git("status", "--porcelain", "--untracked-files=all", cwd=cwd)
        diff = git("diff", "--cached", cwd=cwd) + git("diff", cwd=cwd)
    else:  # push / format-patch: commits que ainda não estão no GitHub
        base = "origin/main" if git("rev-parse", "--verify", "-q", "origin/main", cwd=cwd) else "HEAD~1"
        nomes = git("diff", "--name-only", f"{base}...HEAD", cwd=cwd)
        diff = git("diff", f"{base}...HEAD", cwd=cwd)
    for nome in nomes.splitlines():
        nome = nome.strip().split()[-1] if nome.strip() else ""
        if nome and ARQ_PROIBIDOS.search(nome):
            return bloquear(f"BLOQUEADO: '{nome}' tem dados reais ou credencial e não pode ir para o GitHub. Tire do commit (git reset {nome}) e confira o .gitignore.")
        if nome and DADOS_ARQ.search(nome) and not nome.startswith(PERMITIDOS):
            return bloquear(f"BLOQUEADO: '{nome}' parece contracheque, planilha ou exportação (PDF/Excel/CSV) — dado real não vai para o GitHub. Tire do commit (git reset {nome}).")
    adicionadas = "\n".join(l for l in diff.splitlines() if l.startswith("+") and not l.startswith("+++"))
    m = SEGREDO.search(adicionadas)
    if m:
        tipo = "chave privada do Firebase" if "PRIVATE" in m.group(0) or "private_key" in m.group(0) else "token do GitHub"
        return bloquear(f"BLOQUEADO: o envio contém {tipo}. Remova antes de commitar/enviar e nunca mostre o valor no chat.")
    return 0


def main():
    try:
        dados = json.load(sys.stdin)
    except Exception:
        return 0
    ferramenta = dados.get("tool_name", "")
    entrada = dados.get("tool_input") or {}

    if ferramenta in ("Edit", "Write", "MultiEdit"):
        caminho = entrada.get("file_path", "") or ""
        if ARQ_PROIBIDOS.search(caminho):
            return bloquear(f"BLOQUEADO: {caminho} é dado real ou credencial — não editar por aqui. Use dados fictícios nos testes (veja tests/conferir-abas.test.js).")
        if caminho.endswith("firestore.rules.rh"):
            return perguntar("Mudança nas regras do Firestore (firestore.rules.rh): o CLAUDE.md pede confirmação do Marcelo. Mostre antes x depois com números de linha.")
        return 0

    if ferramenta == "Bash":
        comando = entrada.get("command", "") or ""
        if re.search(r"\bgit\s+(commit|push|format-patch)\b", comando):
            return conferir_envio(comando, dados.get("cwd") or None)
    return 0


if __name__ == "__main__":
    sys.exit(main())
