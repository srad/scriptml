type List a = Nil | Cons of a, List a

let plus =
  fun (a: _) ->
  fun (b: _) ->
    match a with
    | zero -> b
    | succ k, acc -> succ (plus k b)
in

let isNZ =
  fun (n: _) ->
    match n with
    | zero -> zero
    | succ k, acc -> succ zero  (* 1 *)
in

let countNZ =
  fun (xs: _) ->
    match xs with
    | Nil -> zero
    | Cons of h, t -> plus (isNZ h) (countNZ t)
in

countNZ [ zero, succ zero, zero, succ (succ zero), succ zero ]