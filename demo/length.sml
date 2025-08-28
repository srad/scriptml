type List a = Nil | Cons of a, List a

let length =
  fun (xs: _) ->
    match xs with
    | Nil -> zero
    | Cons of h, t -> succ (length t)
in

length [zero, succ zero, succ (succ zero)]
