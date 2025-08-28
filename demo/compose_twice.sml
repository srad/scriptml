let compose =
  fun (f: _) ->
  fun (g: _) ->
  fun (x: _) -> f (g x)
in

let inc = fun (n: _) -> succ n in
let twice = compose inc inc in
twice (succ zero)   (* (1) -> 3 *)
