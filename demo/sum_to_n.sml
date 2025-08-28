let plus =
  fun (a: _) ->
  fun (b: _) ->
    match a with
    | zero -> b
    | succ k, acc -> succ (plus k b)
in

let sumTo =
  fun (n: _) ->
    match n with
    | zero -> zero
    | succ k, acc -> plus (succ k) (sumTo k)
in

sumTo (succ (succ (succ (succ zero))))   (* 1+2+3+4 = 10 *)