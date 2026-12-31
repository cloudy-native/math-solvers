"""Check every puzzle's algebra with SymPy. pip install sympy"""
import json, pathlib, sys
from sympy import symbols, sympify, simplify, expand, real_roots, Rational, sqrt, solveset, S, FiniteSet

ok = True
def report(good, msg):
    global ok; ok &= bool(good); print("  ok  " if good else " FAIL ", msg)

for f in sorted(pathlib.Path(__file__).parent.parent.glob("shorts/*/puzzle.json")):
    v = json.loads(f.read_text())["verify"]; print(f.parent.name)
    a, x = symbols("a x", real=True)
    ns = {"a": a, "x": x, "Rational": Rational, "sqrt": sqrt}
    P = lambda s: sympify(s, locals=ns)
    unknown = ns[v["symbol"]]
    lhs, rhs = map(P, v["equation"]); sols = v["solution"] if isinstance(v["solution"], list) else [v["solution"]]
    for sol in map(P, sols):
        report(simplify((lhs - rhs).subs(unknown, sol)) == 0, f"{v['symbol']} = {sol} satisfies the equation")
    if v.get("complete"):
        report(solveset(lhs - rhs, unknown, S.Reals) == FiniteSet(*map(P, sols)), "no other real solutions")
    for l, r in v.get("identities", []):
        d = P(l) - P(r)
        same = expand(d) == 0 or simplify(d) == 0 or all(abs(d.subs({a: t, x: t}).evalf(40)) < 1e-30 for t in (Rational(-7, 3), Rational(1, 5), Rational(11, 4)))
        report(same, f"{l}  ==  {r}")
    for l, r in v.get("wrong", []):
        report(simplify(P(l) - P(r)) != 0, f"{l}  is not  {r}  (the trap)")
    for p in v.get("no_real_roots", []):
        report(real_roots(P(p)) == [], f"{p} has no real roots")
sys.exit(0 if ok else 1)
