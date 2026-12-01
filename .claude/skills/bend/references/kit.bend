# The proof kit Base does not ship. Copy the defs you need into PROOF.bend
# (a def may only call defs above it, so keep this order). The file checks
# on its own: bun projects/bend-src/bend2/main.ts .claude/skills/bend/references/kit.bend

import Base

# Boolean reflection: the truth of b as a type. A computed check that
# evaluates to True{} is then inhabited by Unit{}.
def T(b: Bool) -> Type:
  match b:
    case True{}:
      Unit
    case False{}:
      Empty

def F(b: Bool) -> Type:
  match b:
    case True{}:
      Empty
    case False{}:
      Unit

# A clash between the Bool constructors is Empty, through the motive.
def false_true(e: {False{} == True{} : Bool}) -> Empty:
  %e : F(_)
  Unit{}

def true_false(e: {True{} == False{} : Bool}) -> Empty:
  %e : T(_)
  Unit{}

# A clash between the Nat constructors, the same way.
def NZ(n: Nat) -> Type:
  match n:
    case 0n:
      Unit
    case 1n+p:
      Empty

def zero_succ(-p: Nat, e: {0n == 1n+p : Nat}) -> Empty:
  %e : NZ(_)
  Unit{}

# Conjunction stated as {True{} == a && b}: split and intro.
def and_split(+a: Bool, -b: Bool, w: {True{} == Bool.and(a, b) : Bool})
  -> {True{} == a : Bool} & {True{} == b : Bool}:
  match a:
    case True{}:
      ({==}, w)
    case False{}:
      Empty.absurd({True{} == False{} : Bool} & {True{} == b : Bool},
        true_false(w))

def and_intro(+a: Bool, -b: Bool, wa: {True{} == a : Bool},
  wb: {True{} == b : Bool}) -> {True{} == Bool.and(a, b) : Bool}:
  %wa : {True{} == Bool.and(_, b) : Bool}
  wb

# Split a Bool.pick on its verdict, keeping the verdict as an equation
# in each arm. Match arms are exclusive, so an affine hypothesis may be
# used in both.
def pick_split(-A: Type, -P: A -> Type, +c: Bool, -a: A, -b: A,
  t: {True{} == c : Bool} -> P(a),
  f: {False{} == c : Bool} -> P(b)) -> P(Bool.pick(A, c, a, b)):
  match c:
    case True{}:
      t({==})
    case False{}:
      f({==})

# Order totality for Nat.is_le, recovered after a Bool branch threw the
# evidence away. Prefer a compare that returns evidence (Or(LE(a,b),
# LE(b,a))) so this is never needed.
def le_flip(a: Nat, b: Nat, e: {False{} == Nat.is_le(a, b) : Bool})
  -> {True{} == Nat.is_le(b, a) : Bool}:
  match a b:
    case 0n 0n:
      {==}
    case 0n 1n+q:
      Empty.absurd({True{} == Nat.is_le(1n+q, 0n) : Bool}, false_true(e))
    case 1n+p 0n:
      {==}
    case 1n+p 1n+q:
      le_flip(p, q, e)

def le_zero(h: Nat) -> {True{} == Nat.is_le(0n, h) : Bool}:
  match h:
    case 0n:
      {==}
    case 1n+p:
      {==}

# A Bool.pick whose "then" arm is True, given the "else" arm is True, is True;
# and a pick whose "then" arm is False that came out True was its "else" arm.
# Both take the verdict c as a parameter, so the split needs no computed match.
def keep(c: Bool, -v: Bool, st: {v == True{} : Bool})
  -> {Bool.pick(Bool, c, True{}, v) == True{} : Bool}:
  match c:
    case True{}:
      {==}
    case False{}:
      st

def unpick(c: Bool, -v: Bool, e: {Bool.pick(Bool, c, False{}, v) == True{} : Bool})
  -> {v == True{} : Bool}:
  match c:
    case True{}:
      Empty.absurd({v == True{} : Bool}, false_true(e))
    case False{}:
      e
