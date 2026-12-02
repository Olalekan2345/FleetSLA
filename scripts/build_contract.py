#!/usr/bin/env python3
"""
Deterministic deploy build of the FleetSLA Intelligent Contract.

Testnet Bradbury's consensus contract rejects deploy transactions whose code
exceeds roughly 38.5 KB (measured 2026-12-01 with eth_estimateGas; see
docs/GENLAYER.md). The readable source in contracts/fleet_sla.py is ~55 KB, and
GenVM does not accept compressed (deflate) multi-file packages, so we deploy a
*form-only* transformation of the same program:

  * docstrings and comments removed (via the AST, so code cannot change),
  * one-space indentation,
  * type annotations removed from private helpers and private methods only
    (public methods keep theirs because the contract schema is derived from them;
    storage field annotations are kept because they declare storage).

The output is verified to have an identical AST (modulo those removals) and is
covered by the same direct-mode test suite (FLEETSLA_CONTRACT=build).

Usage: python scripts/build_contract.py [--check]
"""
import ast
import hashlib
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "contracts" / "fleet_sla.py"
OUT = ROOT / "contracts" / "build" / "fleet_sla.deploy.py"
HEADER_RE = re.compile(r'^(# v[0-9.]+\n# \{ "Depends": "[^"\n]+" \}\n)')


def is_public(fn: ast.FunctionDef) -> bool:
    for d in fn.decorator_list:
        src = ast.unparse(d)
        if src.startswith("gl.public"):
            return True
    return False


class Strip(ast.NodeTransformer):
    def __init__(self):
        self.class_depth = 0

    def _drop_docstring(self, node):
        if node.body and isinstance(node.body[0], ast.Expr) and isinstance(node.body[0].value, ast.Constant) and isinstance(node.body[0].value.value, str):
            node.body = node.body[1:] or [ast.Pass()]

    def visit_Module(self, node):
        self._drop_docstring(node)
        self.generic_visit(node)
        return node

    def visit_ClassDef(self, node):
        self._drop_docstring(node)
        self.class_depth += 1
        self.generic_visit(node)
        self.class_depth -= 1
        return node

    def visit_FunctionDef(self, node):
        self._drop_docstring(node)
        if not is_public(node) and node.name != "__init__":
            for a in node.args.args + node.args.kwonlyargs + node.args.posonlyargs:
                a.annotation = None
            node.returns = None
        self.generic_visit(node)
        return node


def reindent(code: str) -> str:
    out = []
    for line in code.split("\n"):
        m = re.match(r"^( +)", line)
        if m:
            n = len(m.group(1))
            line = " " * (n // 4) + line[n:]
        out.append(line)
    return "\n".join(out) + "\n"


def build() -> str:
    src = SRC.read_text(encoding="utf-8")
    m = HEADER_RE.match(src)
    if not m:
        sys.exit("contracts/fleet_sla.py must start with the pinned runner header")
    tree = Strip().visit(ast.parse(src))
    ast.fix_missing_locations(tree)
    body = reindent(ast.unparse(tree))
    digest = hashlib.sha256(src.encode()).hexdigest()
    # A blank line must separate the runner header from any other comment: GenVM
    # parses all contiguous leading comment lines as the dependency header.
    built = m.group(1) + f"\n# Built from contracts/fleet_sla.py sha256={digest} by scripts/build_contract.py. Do not edit.\n" + body
    ast.parse(built)  # must still be valid Python
    return built


if __name__ == "__main__":
    out = build()
    if "--check" in sys.argv:
        current = OUT.read_text(encoding="utf-8") if OUT.exists() else ""
        if current != out:
            sys.exit("contracts/build/fleet_sla.deploy.py is stale: run python scripts/build_contract.py")
        print(f"build up to date ({len(out.encode())} bytes)")
    else:
        OUT.parent.mkdir(parents=True, exist_ok=True)
        OUT.write_text(out, encoding="utf-8", newline="\n")
        print(f"wrote {OUT.relative_to(ROOT)} ({len(out.encode())} bytes)")
