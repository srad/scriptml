let iterate =
  fun (n: _) ->
  fun (f: _) ->
  fun (x: _) ->
    match n with
    | zero -> x
    | succ k, acc -> f (iterate k f x)
in

(* increment = succ; apply 4 times to 0 → 4 *)
iterate (succ (succ (succ (succ zero)))) (fun (y: _) -> succ y) zero
