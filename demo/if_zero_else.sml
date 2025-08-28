let ifZeroElse =
  fun (n: _) ->
  fun (t: _) ->
  fun (e: _) ->
    match n with
    | zero -> t
    | succ k, acc -> e
in

ifZeroElse zero (succ (succ zero)) (succ zero)   (* if 0 then 2 else 1 → 2 *)
