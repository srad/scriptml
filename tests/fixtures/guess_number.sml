// demo/guess_number.sml
// Interactive binary guess (1..100) with infix operators + IO thunks.

let mid =
  fun (lo: _) ->
  fun (hi: _) ->
    // m = lo + floor((hi - lo)/2)  (floor via (d - (d % 2)) / 2 to avoid fractions)
    let d = hi - lo in
    lo + ((d - (d % 2)) / 2)
in

let loop =
  fun (lo: _) ->
  fun (hi: _) ->
    let d = hi - lo in
    if d = 0 then
      bind (println ("Your number is " ^ hi))
           (fun (_: _) -> pure hi)
    else
      let m = mid lo hi in
      bind (promptYesNo ("Is your number greater than " ^ m ^ "? (y/n)"))
           (fun (yn: _) ->
              if yn = 1 then
                loop (m + 1) hi     // yes → lo = m + 1
              else
                loop lo m)          // no  → hi = m
in

loop 1 100