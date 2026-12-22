#!/usr/bin/env python3
"""
auditoria.py — roda a bateria inteira de uma vez e imprime um resumo curto.

Os outros scripts continuam servindo sozinhos. Este existe porque rodar um a um
custa uma chamada por script e despeja o JSON inteiro de cada um no contexto.

Exemplos:
  python3 scripts/auditoria.py --url https://exemplo.com.br --out ./ux-audit
  python3 scripts/auditoria.py --path pagina.html --out ./ux-audit
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import os
import pathlib
import subprocess
import sys

# Sem __pycache__ na pasta da skill, que e do plugin (vale para os filhos tambem).
sys.dont_write_bytecode = True
os.environ["PYTHONDONTWRITEBYTECODE"] = "1"
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from _common import ensure_out, posix  # noqa: E402

AQUI = pathlib.Path(__file__).resolve().parent
PARALELOS = {
    "capture": "capture.json", "run_axe": "axe.json", "contrast_audit": "contrast.json",
    "keyboard_walk": "keyboard.json", "check_states": "states.json", "extract_tokens": "tokens.json",
}
# Tres navegadores por vez cabem numa maquina de 8 GB.
AO_MESMO_TEMPO = 3
TETO_S = 600


def rodar(script, arquivo, args_extra, out_dir):
    """Devolve (json, erro). O JSON antigo sai antes: resultado de outra rodada
    nao pode passar por medicao desta."""
    destino = pathlib.Path(out_dir) / arquivo
    destino.unlink(missing_ok=True)
    try:
        p = subprocess.run([sys.executable, str(AQUI / (script + ".py")), *args_extra],
                           capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=TETO_S)
    except subprocess.TimeoutExpired:
        return None, "passou de %d s" % TETO_S
    try:
        dados = json.loads(destino.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None, "sem resultado: %s" % ((p.stderr or "").strip()[-200:] or "saida %s" % p.returncode)
    return dados, dados.get("error")


def lista(itens, teto=8):
    itens = list(dict.fromkeys(itens))
    resto = " e mais %d" % (len(itens) - teto) if len(itens) > teto else ""
    return ", ".join(itens[:teto]) + resto if itens else "nenhum"


def r_axe(d):
    return "acessibilidade (axe): regras violadas: %s" % lista(d["summary"]["regras_violadas_unicas"])


def r_contraste(d):
    casos = ["%s %s:1 (minimo %s)" % (c["selector"], c["ratio"], c["required"]) for c in d["piores_casos"]]
    por_tela = [v["reprovam_aa"] for v in d["summary"].values() if isinstance(v, dict) and "reprovam_aa" in v]
    return "contraste: ate %d elementos reprovados por tela; piores: %s" % (max(por_tela, default=0), lista(casos, 3))


def r_teclado(d):
    telas = [v for v in d["summary"].values() if isinstance(v, dict)]
    junta = lambda campo: [s for t in telas for s in (t.get(campo) or [])]
    return "teclado: armadilha de foco: %s; sem indicador de foco: %s; clicaveis sem teclado: %s" % (
        "SIM" if any(t.get("armadilha_de_foco") for t in telas) else "nao",
        lista(junta("sem_indicador_de_foco"), 4),
        lista([str(s) for s in junta("clicaveis_sem_acesso_por_teclado")], 4))


def r_estados(d):
    s = d["summary"]
    return "estados (hover, foco, disabled): %d problemas: %s" % (
        s["total_issues"], lista("%s x%s" % i for i in s["issues_por_id"].items()))


def r_captura(d):
    s = d["summary"]
    return "tela: estouro horizontal em: %s; alvos de toque pequenos: %s; midia sem dimensao: %s; erros de console: %s" % (
        lista(v for v, tem in s["estouro_horizontal"].items() if tem),
        max(s["alvos_de_toque_pequenos"].values(), default=0),
        max(s["midia_sem_dimensao"].values(), default=0), s["erros_de_console_total"])


def r_tokens(d):
    return "visual: %s" % (" ".join(d["diagnostico"]) or "nada fora do padrao")


def r_velocidade(d):
    partes = []
    for p in d["profiles"]:
        if p.get("error") or not p.get("metrics"):
            partes.append("perfil %s NAO MEDIDO (%s)" % (p["profile"], (p.get("error") or "sem dados")[:200]))
            continue
        m = p["metrics"]
        ms = lambda n: "sem valor" if m[n]["value_ms"] is None else "%d ms (%s)" % (m[n]["value_ms"], m[n]["rating"])
        partes.append("perfil %s: LCP %s, CLS %s (%s), TBT %s" % (
            p["profile"], ms("lcp"), m["cls"]["value"], m["cls"]["rating"], ms("tbt")))
    return "velocidade: " + "; ".join(partes)


RESUMOS = {
    "capture": r_captura, "run_axe": r_axe, "contrast_audit": r_contraste, "keyboard_walk": r_teclado,
    "check_states": r_estados, "extract_tokens": r_tokens, "measure_cwv": r_velocidade,
}


def main():
    ap = argparse.ArgumentParser(description="Roda as sete medicoes e o relatorio, e imprime um resumo curto.")
    alvo = ap.add_mutually_exclusive_group(required=True)
    alvo.add_argument("--url", help="URL da pagina (http/https).")
    alvo.add_argument("--path", help="Arquivo HTML local.")
    ap.add_argument("--out", default="./ux-audit", help="Pasta dos resultados (padrao: ./ux-audit).")
    a = ap.parse_args()
    if a.path and not os.path.isfile(a.path):
        ap.error("arquivo nao encontrado: %s" % a.path)
    out = ensure_out(a.out)
    base = (["--url", a.url] if a.url else ["--path", a.path]) + ["--out", out]
    feitos = {}
    with concurrent.futures.ThreadPoolExecutor(AO_MESMO_TEMPO) as fila:
        futuros = {s: fila.submit(rodar, s, arq, base, out) for s, arq in PARALELOS.items()}
        for s, f in futuros.items():
            feitos[s] = f.result()
    # Sozinho, no fim: velocidade medida com outros navegadores abertos mente.
    feitos["measure_cwv"] = rodar("measure_cwv", "cwv.json", base, out)
    _, erro_rel = rodar("build_report", "build_report.json", ["--in", out, "--out", out, "--target", a.url or a.path], out)

    falhas = 0
    print("Auditoria de %s" % (a.url or a.path))
    for s, (dados, erro) in feitos.items():
        if not erro:
            try:
                print("- " + RESUMOS[s](dados))
                continue
            except (KeyError, TypeError, AttributeError) as exc:
                erro = "resumo ilegivel (%s: %s); veja o JSON" % (type(exc).__name__, exc)
        falhas += 1
        print("- %s: NAO MEDIDO (%s)" % (s, str(erro)[:300]))
    print("Relatorio: %s" % (posix(os.path.join(out, "relatorio.md")) if not erro_rel else "NAO GERADO (%s)" % erro_rel))
    print("Nada acima substitui olhar os PNGs e o checklist manual.")
    return 1 if falhas == len(feitos) else 0


if __name__ == "__main__":
    sys.exit(main())
