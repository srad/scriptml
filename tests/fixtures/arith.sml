let plus =
  fun (a: _) ->
  fun (b: _) ->
    match a with
    | zero -> b
    | succ k, acc -> succ (plus k b)
in

println (plus 2 1)