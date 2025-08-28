let plus =
  fun (a: _) ->
  fun (b: _) ->
    match a with
    | zero -> b
    | succ k, acc -> succ (plus k b)
in

let times =
  fun (a: _) ->
  fun (b: _) ->
    match a with
    | zero -> zero
    | succ k, acc -> plus b (times k b)
in

let pow =
  fun (a: _) ->
  fun (b: _) ->
    match a with
    | zero -> succ zero              (* b^0 = 1 *)
    | succ k, acc -> times b (pow k b)
in

let factorial =
  fun (n: _) ->
    match n with
    | zero -> succ zero              (* 0! = 1 *)
    | succ k, acc -> times (succ k) (factorial k)
in

(* 3 + 2, 3 * 2, 3^2, 4! *)
plus (succ (succ (succ zero))) (succ (succ zero))