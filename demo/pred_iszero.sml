let pred =
  fun (n: _) ->
    match n with
    | zero -> zero
    | succ k, acc -> k
in

let isZero =
  fun (n: _) ->
    match n with
    | zero -> succ zero   (* true = 1 *)
    | succ k, acc -> zero (* false = 0 *)
in

pred (succ (succ zero))
