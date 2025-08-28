// tests/fixtures/nim_21.sml
// Nim-21: 21 sticks, take 1..3. You move first; computer replies.
// Answer y/n to prompts.

let maxTake =
  fun (n: _) ->
    if n >= 3 then 3 else n
in

// Ask for a legal move 1..k, trying k, k-1, ... 1
let askFrom =
  fun (k: _) ->
    if k = 1 then
      bind (promptYesNo ("Take 1? (y/n)"))
           (fun (yn: _) -> if yn = 1 then pure 1 else pure 1)  // default to 1 on "no"
    else
      bind (promptYesNo ("Take " ^ k ^ "? (y/n)"))
           (fun (yn: _) -> if yn = 1 then pure k else askFrom (k - 1))
in

let askMove =
  fun (n: _) ->
    let k = maxTake n in
    askFrom k
in

// Computer tries to leave a multiple of 4
let compMove =
  fun (n: _) ->
    let r = n % 4 in
    let t = if r = 0 then 1 else r in
    if t > n then n else t
in

let play =
  fun (n: _) ->
    if n = 0 then
      println "You took the last stick. You win!"
    else
      bind (println ("Sticks remaining: " ^ n))
      (fun (_: _) ->
        bind (askMove n)
        (fun (m: _) ->
          let n1 = n - m in
          if n1 = 0 then
            println "You took the last stick. You win!"
          else
            let c  = compMove n1 in
            let n2 = n1 - c in
            bind (println ("I take " ^ c ^ "."))
            (fun (_: _) ->
              if n2 = 0 then
                println "I took the last stick. I win!"
              else
                play n2)))
in

play 21
