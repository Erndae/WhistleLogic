/* WhistleLogic -- make-the-call plays: the play data and the play engine.
   Loaded before the main app script, which folds WL_PLAYS into the question
   bank (cat "play") and mounts WLPlayer on the Scenarios page and in tests.

   Coordinates are the app's court units: sidelines x 10 and 290, division
   line y 10, end line y 370, basket 150,350. Lead/Trail spots are the same
   2-person starting spots the Court tab uses.

   moves  {player: [[ms, x, y], ...]}  dots glide between their listed points
   ball   [[ms, "A1"] | [ms, x, y], ...] held by a player, or loose at a point
   reach  [[player, target player or "ball", from ms, to ms], ...]  an arm out
   offMoves {official: [[ms, x, y], ...]}  an official on the move
   spots  {official: [x, y]}  where they end up, shown once it's answered
   air    {player: [[ms, 0..1], ...]}  how far off the floor (dot grows + shadow)
   steps  [[ms, text], ...]  still frames, captioned in half-speed + step mode
   view   top-left corner of the part of the court shown                      */
(function(){
"use strict";

var PLAYS = [
  {
    id:5001, type:"play", cat:"play", title:"Drive to the rim", view:[-8,92],
    ref:"Rule 4-23", refs:["Rule 4-7","Rule 4-19"], signal:36, signalName:"Player / team control foul",
    set:"2-person crew. A1 has the ball up top.",
    saw:"A1 and B2 collide, chest to chest.",
    q:"A1 drives from the top of the key. B2 slides over, gets both feet down facing A1, and is there before A1 arrives. A1 runs into B2's chest. What's your call?",
    opts:["Blocking foul on B2","Charging foul on A1","No call"], a:1,
    ex:"B2 beat A1 to the spot, with both feet on the floor and torso facing A1, so B2 had legal guarding position. A player with the ball has to stop or go around a defender who is already there. A1 had the ball, so it's a player-control foul: no free throws.",
    who:"L", cover:"Lead, looking into the lane from the end line.",
    freeze:2500, at:[172,279],
    officials:{L:[270,355],T:[25,150]},
    moves:{
      A1:[[0,150,150],[350,150,150],[700,140,157],[1350,180,214],[2500,176,268]],
      B1:[[0,150,180],[450,150,180],[750,130,190],[1050,134,202],[1400,152,212],[2500,150,246]],
      B2:[[0,190,326],[900,190,326],[1650,168,291],[2500,168,291]],
      A5:[[0,216,322],[1200,216,322],[2500,222,314]],
      A2:[[0,46,222],[2500,42,232]], B3:[[0,73,232],[2500,76,250]],
      A3:[[0,264,212],[2500,266,206]], B5:[[0,238,226],[2500,234,236]],
      A4:[[0,38,335]], B4:[[0,66,330],[1200,66,330],[2500,80,326]]
    },
    ball:[[0,"A1"]], air:{},
    steps:[[0,"A1 has it up top. B2 is guarding on the block."],[1050,"A1 beats B1. B2 starts to slide."],[1700,"B2 is there: feet down, facing A1. A1 still has room."],[2500,"A1 runs into B2's chest."]]
  },
  {
    id:5002, type:"play", cat:"play", title:"Layup traffic", view:[-8,92],
    ref:"Rule 4-23", refs:["Rule 4-1","Rule 4-7"], signal:34, signalName:"Blocking",
    set:"2-person crew. A1 has the ball on the wing.",
    saw:"The shot is away. A1 comes down on B2.",
    q:"A1 drives and jumps for a layup. After A1 has left the floor, B2 slides underneath. A1 releases the shot and lands on B2. What's your call?",
    opts:["Blocking foul on B2","Charging foul on A1","No call"], a:0,
    ex:"To take contact from a player who is in the air, the defender has to be in legal position before that player leaves the floor. B2 got there late, so the contact is on B2. A1 is still an airborne shooter: two free throws if the shot misses, or the basket and one if it goes in.",
    who:"L", cover:"Lead. The drive comes down Lead's side to the basket.",
    freeze:2750, at:[161,325],
    officials:{L:[270,355],T:[25,150]},
    moves:{
      A1:[[0,248,190],[350,248,190],[800,244,206],[1450,212,272],[1900,192,302],[2750,172,325]],
      B1:[[0,224,206],[450,224,206],[900,217,208],[1450,194,252],[1900,196,274],[2750,196,302]],
      B2:[[0,116,316],[2050,116,316],[2600,149,325],[2750,149,325]],
      A5:[[0,88,324],[2750,84,316]],
      A2:[[0,140,160],[2750,146,168]], B3:[[0,144,190],[2750,150,208]],
      A3:[[0,45,222],[2750,42,226]], B4:[[0,72,232],[2750,78,248]],
      A4:[[0,34,340]], B5:[[0,61,336]]
    },
    ball:[[0,"A1"],[2250,"A1"],[2700,150,347],[2750,150,346]],
    air:{A1:[[1900,0],[2300,1],[2750,.25]]},
    steps:[[0,"A1 has it on the wing. B2 is away from the ball."],[1880,"A1 is about to leave the floor. B2 hasn't moved."],[2300,"A1 is in the air. B2 is still sliding under."],[2750,"A1 lands on B2."]]
  },
  {
    id:5003, type:"play", cat:"play", title:"Loose ball at the line", view:[-8,-86],
    ref:"Rule 9-9", refs:["Rule 4-4"], signal:0,
    set:"2-person crew. Team A has the ball in its frontcourt, below the line.",
    saw:"A2 is the first to touch it in the backcourt.",
    q:"Team A has team control in its frontcourt. A1 passes toward A2, but B1 tips the ball and it rolls into Team A's backcourt. A2 runs back and is the first to pick it up. What's your call?",
    opts:["Backcourt violation on Team A","Legal, play on","Held ball"], a:1,
    ex:"For a backcourt violation, Team A has to be the last to touch the ball in the frontcourt before it goes back. B1's tip was the last touch, so either team may go get it. A2 can pick it up and play on.",
    who:"T", cover:"Trail, who has the division line.",
    freeze:2350, at:[206,-40],
    officials:{T:[275,120]},
    moves:{
      A1:[[0,66,96],[2350,76,84]],
      B1:[[0,94,112],[550,94,112],[950,132,88],[2350,162,34]],
      A2:[[0,226,72],[950,222,66],[2200,212,-28],[2350,210,-32]],
      B2:[[0,224,102],[950,224,96],[2350,226,8]],
      A3:[[0,52,184]], B3:[[0,80,190]], A4:[[0,196,184]], B4:[[0,192,156],[950,192,156],[2350,186,112]]
    },
    ball:[[0,"A1"],[600,"A1"],[960,143,80],[2200,204,-44],[2350,204,-44]], air:{},
    steps:[[0,"Team A has control in the frontcourt."],[960,"B1 gets a hand on the pass."],[1650,"The ball rolls over the division line."],[2350,"A2 is first to it in the backcourt."]]
  },
  {
    id:5004, type:"play", cat:"play", title:"Swing around the top", view:[-8,92],
    ref:"Rule 9-7", refs:[], signal:26, signalName:"Three-second violation",
    set:"2-person crew. Watch the whole floor, not just the ball.",
    saw:"A1 has the ball back up top.",
    q:"Team A swings the ball around the top of the arc for more than four seconds. The whole time, A4 stands still inside the free-throw lane, not shooting and not moving out. What's your call?",
    opts:["Three-second violation on A4","No call, A4 never touched the ball","Technical foul on A4"], a:0,
    ex:"An offensive player can't stay in the lane more than three seconds while that player's team controls the ball in the frontcourt. Touching the ball has nothing to do with it. Team B gets a throw-in at the spot nearest the violation.",
    who:"L", cover:"Lead most likely has this one: the ball stays above the free-throw line extended while A4 is in the lane.",
    freeze:4900, at:[172,262], count:["A4",500],
    officials:{L:[270,355],T:[25,150]},
    moves:{
      A1:[[0,150,152],[4900,150,156]], B1:[[0,150,181],[900,132,186],[2300,150,181],[3500,168,186],[4900,150,184]],
      A2:[[0,56,180],[4900,54,186]], B2:[[0,82,194],[900,78,200],[4900,84,198]],
      A3:[[0,246,184],[4900,248,180]], B3:[[0,220,198],[3400,224,202],[4900,218,196]],
      A4:[[0,206,258],[500,172,262],[4900,172,262]], B5:[[0,180,290],[500,154,284],[4900,154,284]],
      A5:[[0,40,328],[4900,44,322]], B4:[[0,68,322],[4900,72,314]]
    },
    ball:[[0,"A1"],[600,"A1"],[1000,"A2"],[1900,"A2"],[2300,"A1"],[3000,"A1"],[3400,"A3"],[4200,"A3"],[4600,"A1"]], air:{},
    steps:[[0,"A1 has it up top. A4 steps into the lane."],[1500,"A2 has the ball. A4 is in the lane."],[2600,"Back to A1. A4 hasn't moved."],[3800,"A3 has it. A4 is still in the lane."],[4900,"More than four seconds in the lane."]]
  },
  {
    id:5005, type:"play", cat:"play", title:"Meeting at the rim", view:[-8,92],
    ref:"Rule 4-45", refs:["Rule 4-27"], signal:0,
    set:"2-person crew. A1 has the ball on the left wing.",
    saw:"A1's arm brushed B2's raised arm, above B2's head.",
    q:"B2 is set in front of the basket. A1 drives and jumps to shoot. B2 jumps straight up with arms raised, without moving toward A1. A1's arm brushes B2's arm above B2's head. What's your call?",
    opts:["Shooting foul on B2","No call","Charging foul on A1"], a:1,
    ex:"B2 is entitled to the space straight above their own body. B2 went straight up and stayed there, and the contact came from A1's movement, so B2 didn't foul. The brush didn't move B2 off the spot, so it's incidental. Play on.",
    who:"L", cover:"Lead, watching the defender's body all the way up.",
    freeze:2400, at:[148,293],
    officials:{L:[270,355],T:[25,150]},
    moves:{
      A1:[[0,92,172],[350,92,172],[750,96,186],[1350,126,236],[1850,138,264],[2400,146,281]],
      B1:[[0,108,197],[450,108,197],[800,126,194],[1350,158,220],[2400,182,256]],
      B2:[[0,150,306]],
      A5:[[0,208,322],[2400,204,312]],
      A2:[[0,178,160],[2400,184,168]], B3:[[0,176,189],[2400,178,204]],
      A3:[[0,264,212]], B4:[[0,238,226],[2400,232,236]],
      A4:[[0,38,335]], B5:[[0,66,328],[2400,78,322]]
    },
    ball:[[0,"A1"]],
    air:{A1:[[1850,0],[2300,1],[2400,1]], B2:[[1950,0],[2350,1],[2400,1]]}, arms:["B2"],
    steps:[[0,"B2 is already set in front of the basket."],[1850,"A1 goes up. B2 is on the same spot."],[2150,"B2 goes straight up, arms raised."],[2400,"The arms brush. B2 never moved forward."]]
  },
  {
    id:5011, type:"play", cat:"play", title:"Rebound from behind", view:[-8,92],
    ref:"Rule 4-37", refs:["Rule 10-7"], signal:0,
    set:"2-person crew. A3 is about to shoot from the right wing.",
    saw:"B5 comes down with the rebound from behind A5.",
    q:"A3's shot misses. A5 has inside position. B5 is behind A5, jumps, reaches up over A5 and takes the rebound. A5 never gets moved. What's your call?",
    opts:["Pushing foul on B5","No call","Held ball"], a:1,
    ex:"There is no such call as \u201cover the back.\u201d It's a push or it's nothing. B5 is taller or jumped higher and got the ball without moving A5 off the spot, so there's nothing to call. Watch for a push, not for how it looks.",
    who:"L", cover:"Lead, watching the bodies under the basket, not the ball.",
    freeze:2600, at:[174,298],
    officials:{L:[270,355],T:[25,150]},
    moves:{
      A3:[[0,250,196],[2600,246,204]], B3:[[0,226,212],[500,226,212],[2600,214,244]],
      A5:[[0,190,300],[900,172,312],[2600,172,312]], B5:[[0,204,276],[1000,178,284],[2600,178,284]],
      A1:[[0,146,154],[2600,146,162]], B1:[[0,148,184],[2600,150,206]],
      A2:[[0,50,206],[2600,54,212]], B2:[[0,76,220],[2600,92,250]],
      A4:[[0,92,300],[2600,112,304]], B4:[[0,112,314],[2600,126,326]]
    },
    ball:[[0,"A3"],[500,"A3"],[1350,150,348],[1950,171,303],[2250,171,303],[2600,"B5"]],
    air:{A3:[[250,0],[500,1],[850,0]], B5:[[1450,0],[1950,1],[2250,1],[2600,.5]], A5:[[1600,0],[1950,.35],[2400,0]]},
    reach:[["B5","ball",1700,2400]],
    steps:[[0,"A3 gets ready to shoot. A5 and B5 head for the lane."],[1000,"A5 has inside position. B5 is behind."],[1950,"B5 reaches up over A5. A5 is still on the same spot."],[2600,"B5 has the ball. A5 never moved."]]
  },
  {
    id:5012, type:"play", cat:"play", title:"Battle on the boards", view:[-8,92],
    ref:"Rule 10-7", refs:["Rule 4-37","Rule 4-19"], signal:35, signalName:"Pushing",
    set:"2-person crew. A2 is about to shoot from the left wing.",
    saw:"B5 comes down with the rebound. A5 is under the basket.",
    q:"A2's shot misses. A5 has inside position. B5 comes from behind, and B5's body knocks A5 forward, off the spot. B5 takes the rebound. What's your call?",
    opts:["Pushing foul on B5","No call","Foul on A5"], a:0,
    ex:"That's a push. It isn't \u201cover the back,\u201d because there is no such call. A5 had the spot and B5 moved A5 off it to get the ball. Nobody had control yet, so it's a common foul: a throw-in for Team A, or free throws if Team A is in the bonus.",
    who:"L", cover:"Lead, watching the bodies under the basket, not the ball.",
    freeze:2500, at:[130,314],
    officials:{L:[270,355],T:[25,150]},
    moves:{
      A2:[[0,52,196],[2500,56,204]], B2:[[0,76,212],[500,76,212],[2500,88,242]],
      A5:[[0,108,300],[900,128,308],[1600,128,308],[2050,137,333],[2500,139,337]], B5:[[0,96,276],[1000,122,283],[1550,123,284],[2050,130,309],[2500,130,310]],
      A1:[[0,154,154],[2500,154,162]], B1:[[0,152,184],[2500,150,206]],
      A3:[[0,250,206],[2500,246,212]], B3:[[0,224,220],[2500,208,250]],
      A4:[[0,208,300],[2500,190,304]], B4:[[0,188,314],[2500,176,328]]
    },
    ball:[[0,"A2"],[500,"A2"],[1350,150,348],[1950,133,304],[2500,"B5"]],
    air:{A2:[[250,0],[500,1],[850,0]], B5:[[1550,0],[1950,.9],[2500,.2]]},
    reach:[["B5","ball",1700,2400]],
    steps:[[0,"A2 gets ready to shoot. A5 and B5 head for the lane."],[1000,"A5 has inside position. B5 is behind."],[1950,"B5 goes through A5. A5 is moving off the spot."],[2500,"B5 has the ball. A5 got knocked under the basket."]]
  },
  {
    id:5013, type:"play", cat:"play", title:"Bringing it up", view:[-8,-86],
    ref:"Rule 10-7", refs:["Rule 4-24"], signal:32, signalName:"Hand check",
    set:"2-person crew. A1 is bringing the ball up against pressure.",
    saw:"A1 crosses half court with B1 alongside.",
    q:"A1 dribbles up the floor. B1 runs alongside, puts a hand on A1's hip and leaves it there the whole way. What's your call?",
    opts:["No call, A1 kept going","Foul on B1","Foul on A1"], a:1,
    ex:"A defender can't put a hand on the dribbler and keep it there. It lets B1 control where A1 goes and how fast. A1 doesn't have to fall or lose the ball for it to be a foul. Call it early and it usually cleans up the rest of the game.",
    who:"T", cover:"Trail, who has the ball coming up the floor.",
    freeze:3000, at:[168,58],
    officials:{T:[28,-30]},
    moves:{
      A1:[[0,196,-62],[500,192,-44],[1300,176,-8],[2200,186,34],[3000,180,66]],
      B1:[[0,172,-36],[500,168,-28],[1300,150,6],[2200,160,46],[3000,154,76]],
      A2:[[0,54,40],[3000,48,150]], B2:[[0,78,62],[3000,74,166]],
      A3:[[0,262,60],[3000,262,168]], B3:[[0,238,84],[3000,236,184]],
      A4:[[0,116,110],[3000,112,196]], B4:[[0,138,128],[1600,142,160],[3000,138,186]]
    },
    ball:[[0,"A1"]], air:{},
    reach:[["B1","A1",600,3000]],
    steps:[[0,"A1 starts up the floor. B1 picks up."],[700,"B1's hand goes on A1's hip."],[1900,"The hand is still there."],[3000,"All the way past half court, and it never came off."]]
  },
  {
    id:5014, type:"play", cat:"play", title:"Screen on the right", view:[-8,92],
    ref:"Rule 4-40", refs:["Rule 10-7"], signal:0,
    set:"2-person crew. A1 has the ball on the right wing. A4 is coming up to screen.",
    saw:"A1 is free in the middle. B1 went under.",
    q:"A4 comes up to screen B1 and is still sliding when B1 gets there. B1 goes around A4, and the two never touch. What's your call?",
    opts:["Illegal screen on A4","No call","Blocking foul on B1"], a:1,
    ex:"A moving screen isn't a foul by itself. There has to be illegal contact. A4 was still moving, but B1 got around clean and nobody touched, so play on.",
    who:"T", cover:"Trail, who has the ball and the screen above the free-throw line.",
    freeze:2600, at:[178,206],
    officials:{L:[270,355],T:[25,150]},
    moves:{
      A1:[[0,236,186],[900,236,186],[1500,206,164],[2600,142,170]],
      B1:[[0,216,206],[900,214,208],[1400,208,240],[1900,180,243],[2600,142,214]],
      A4:[[0,168,262],[900,184,214],[1700,178,204],[2600,172,196]], B4:[[0,168,290],[1200,176,272],[2600,172,262]],
      A2:[[0,48,210],[2600,46,204]], B2:[[0,74,222],[2600,82,218]],
      A3:[[0,40,330]], B3:[[0,68,324],[2600,78,318]],
      A5:[[0,226,318],[2600,230,312]], B5:[[0,202,314],[2600,200,304]]
    },
    ball:[[0,"A1"]], air:{},
    steps:[[0,"A4 heads up to screen for A1."],[900,"A4 gets there but keeps sliding."],[1900,"B1 goes under. There's space between them."],[2600,"B1 is through. They never touched."]]
  },
  {
    id:5015, type:"play", cat:"play", title:"Screen on the left", view:[-8,92],
    ref:"Rule 4-40", refs:["Rule 4-19","Rule 10-7"], signal:36, signalName:"Player / team control foul",
    set:"2-person crew. A1 has the ball on the left wing. A4 is coming up to screen.",
    saw:"B1 and A4 run into each other. A1 is free in the middle.",
    q:"A4 comes up to screen B1 and is still sliding when B1 gets there. A4 slides into B1 and knocks B1 off the path. What's your call?",
    opts:["No call","Blocking foul on B1","Illegal screen on A4"], a:2,
    ex:"A4 was still moving into B1's path when they made contact, so the contact is on A4. Team A has the ball, so it's a team-control foul: no free throws, and Team B gets a throw-in.",
    who:"T", cover:"Trail, who has the ball and the screen above the free-throw line.",
    freeze:2200, at:[108,197],
    officials:{L:[270,355],T:[25,150]},
    moves:{
      A1:[[0,62,186],[900,62,186],[1500,96,160],[2200,142,162]],
      B1:[[0,82,206],[900,84,206],[1700,101,190],[2200,91,193]],
      A4:[[0,134,262],[900,134,218],[1700,123,201],[2200,113,201]], B4:[[0,132,290],[1200,126,272],[2200,128,258]],
      A2:[[0,252,210],[2200,254,204]], B2:[[0,226,222],[2200,218,218]],
      A3:[[0,262,300]], B3:[[0,234,300],[2200,224,294]],
      A5:[[0,74,318],[2200,70,312]], B5:[[0,98,314],[2200,100,304]]
    },
    ball:[[0,"A1"]], air:{},
    steps:[[0,"A4 heads up to screen for A1."],[900,"B1 starts to chase. A4 is still sliding."],[1700,"A4 slides into B1."],[2200,"B1 got knocked off the path."]]
  },
  {
    id:5016, type:"play", cat:"play", title:"Staying in front", view:[-8,92],
    ref:"Rule 4-23", refs:["Rule 4-7","Rule 4-19"], signal:36, signalName:"Player / team control foul",
    set:"2-person crew. B1 is guarding A1 up top.",
    saw:"A1 and B1 collide, chest to chest.",
    q:"B1 is set in front of A1, facing up. A1 drives. B1 slides sideways and back to stay in front, and is still moving when A1 runs into the middle of B1's chest. What's your call?",
    opts:["Blocking foul on B1, still moving","No call","Charging foul on A1"], a:2,
    ex:"A defender doesn't have to be standing still. B1 had legal guarding position first, and after that B1 can move sideways or back to keep it. B1 just can't move forward into A1. The contact was in the chest, so it's a player-control foul: no free throws.",
    who:"T", cover:"Trail, with the drive on Trail’s side of the floor.",
    freeze:2300, at:[89,236],
    officials:{L:[270,355],T:[25,150]},
    moves:{
      A1:[[0,150,150],[500,150,150],[1100,124,164],[1700,100,194],[2300,92,224]],
      B1:[[0,150,181],[600,148,182],[1200,118,201],[1700,96,228],[2300,87,248]],
      A2:[[0,252,210],[2300,254,216]], B2:[[0,224,220],[2300,214,232]],
      A3:[[0,38,196],[2300,34,182]], B3:[[0,54,222],[2300,48,212]],
      A4:[[0,200,290],[2300,196,284]], B4:[[0,182,308],[2300,176,302]],
      A5:[[0,240,314]], B5:[[0,214,322],[2300,208,324]]
    },
    ball:[[0,"A1"]], air:{},
    steps:[[0,"B1 is set: both feet down, facing A1."],[1200,"A1 drives. B1 slides to stay in front."],[1700,"B1 is still moving, sideways and back."],[2300,"A1 runs into the middle of B1's chest."]]
  },
  {
    id:5017, type:"play", cat:"play", title:"Shot on the right side", view:[-8,92],
    ref:"Rule 4-25", refs:["Rule 4-44"], signal:3, signalName:"Held ball",
    set:"2-person crew. A1 has the ball on the right wing.",
    saw:"A1 lands still holding the ball. B2's hand is on it.",
    q:"A1 jumps to shoot. B2 gets a hand on the ball and keeps it there, so A1 can't get the shot off. A1 lands still holding the ball. What's your call?",
    opts:["Traveling on A1","Shooting foul on B2","Held ball"], a:2,
    ex:"B2's hand stopped an airborne player from letting the ball go. That's a held ball, even though A1 came back down with it. Go to the possession arrow.",
    who:"L", cover:"Lead, with the matchup down low.",
    freeze:2800, at:[196,280],
    officials:{L:[270,355],T:[25,150]},
    moves:{
      A1:[[0,246,192],[400,246,192],[1100,224,234],[1700,206,262],[2800,204,266]],
      B1:[[0,266,212],[500,266,212],[1100,252,250],[2800,240,272]],
      B2:[[0,160,306],[900,162,306],[1700,186,290],[2800,186,292]],
      A5:[[0,118,314],[2800,122,306]], A2:[[0,142,156],[2800,148,162]], B3:[[0,144,186],[2800,150,204]],
      A3:[[0,48,212],[2800,46,206]], B4:[[0,76,222],[2800,86,230]], A4:[[0,38,332]], B5:[[0,94,306],[2800,98,296]]
    },
    ball:[[0,"A1"]],
    air:{A1:[[1700,0],[2050,1],[2400,.8],[2800,0]], B2:[[1750,0],[2050,1],[2400,.8],[2800,0]]},
    reach:[["B2","ball",1900,2800]],
    steps:[[0,"A1 has it on the wing."],[1700,"A1 pulls up to shoot. B2 is there."],[2050,"Both go up. B2's hand is on the ball."],[2800,"They land. The hand never came off the ball."]]
  },
  {
    id:5018, type:"play", cat:"play", title:"Shot on the left side", view:[-8,92],
    ref:"Rule 4-44", refs:["Rule 4-25"], signal:22, signalName:"Traveling",
    set:"2-person crew. A1 has the ball on the left wing.",
    saw:"A1 lands still holding the ball.",
    q:"A1 jumps to shoot. B2 slaps at the ball and the hand comes right off. A1 could still shoot, but lands still holding the ball. What's your call?",
    opts:["Traveling on A1","Held ball","No call"], a:0,
    ex:"B2 only touched the ball. A1 could still have shot or passed, but came down with it. That's traveling. If B2's hand had stayed on and stopped the release, it would be a held ball.",
    who:"L", cover:"Lead, with the matchup down low.",
    freeze:2800, at:[97,266],
    officials:{L:[270,355],T:[25,150]},
    moves:{
      A1:[[0,54,192],[400,54,192],[1100,76,234],[1700,96,262],[2800,97,266]],
      B1:[[0,34,212],[500,34,212],[1100,48,250],[2800,60,274]],
      B2:[[0,140,306],[900,138,306],[1700,116,289],[2800,118,294]],
      A5:[[0,182,314],[2800,178,306]], A2:[[0,158,156],[2800,152,162]], B3:[[0,156,186],[2800,150,204]],
      A3:[[0,252,212],[2800,254,206]], B4:[[0,224,222],[2800,214,230]], A4:[[0,262,300]], B5:[[0,206,302],[2800,202,290]]
    },
    ball:[[0,"A1"]],
    air:{A1:[[1700,0],[2050,1],[2400,.8],[2800,0]], B2:[[1750,0],[2000,1],[2400,.3],[2600,0]]},
    reach:[["B2","ball",1900,2120]],
    steps:[[0,"A1 has it on the wing."],[1700,"A1 pulls up to shoot. B2 is there."],[2050,"B2 slaps the ball."],[2350,"The hand is off. A1 still has it in the air."],[2800,"A1 lands still holding it."]]
  }
];

/* Three-person mechanics. Coordinates match the coverage presets. Every clip
   freezes before the decision so the official's assignment can be tested. */
var threePositions = {L:[260,370], T:[278,145], C:[12,232]};
var basePlayers = {
  A1:[164,152], B1:[168,179], A2:[232,187], B2:[220,207],
  A3:[51,206], B3:[71,228], A4:[213,297], B4:[198,314],
  A5:[89,321], B5:[100,302]
};
function crewPlay(id, title, details){
  var moves = {};
  Object.keys(basePlayers).forEach(function(name){
    moves[name] = [[0].concat(basePlayers[name])];
  });
  Object.assign(moves, details.moves);
  Object.keys(moves).forEach(function(name){ if(!moves[name]) delete moves[name]; });   // null = not in this part of the floor
  var play = Object.assign({
    id:id, title:title, crew:3, cat:"play", type:"play", view:[-8,98],
    officials:threePositions, air:{}, refs:[], signal:0,
    opts:["Lead","Trail","Center"]
  }, details, {moves:moves});
  PLAYS.push(play);
}
PLAYS.forEach(function(play){ play.crew = 2; });

crewPlay(5006, "Left-wing release", {
  set:"Three-person crew. Lead and Trail are on the right. A3 spots up on the left wing.",
  q:"A3 catches on the left wing and releases a long try. Whose primary three-point coverage includes this part of the arc?",
  saw:"A3 releases from the left wing. Who covers this try?", a:2, who:"C",
  ex:"The release is on Center’s side of the arc, well outside the near lane line extended. Center judges whether A3 was behind the line at release.",
  cover:"Center covers the left-wing release in this alignment.", ref:"Officials Manual, Three-Point Responsibilities (Crew of Three)",
  freeze:2300, at:[47,196], moves:{A3:[[0,59,215],[950,47,196]],B3:[[0,73,232],[2250,58,216]]},
  ball:[[0,"A1"],[420,"A1"],[1060,"A3"],[1850,"A3"],[2300,98,264]], air:{A3:[[1500,0],[1850,1],[2300,.4]]},
  steps:[[0,"A3 steps out to the left wing."],[1060,"The pass reaches A3."],[1850,"A3 rises for the try."],[2300,"Read the shooter's location at release."]]
});
crewPlay(5007, "Right-wing release", {
  set:"Three-person crew. Trail is on the right sideline. A2 moves outside the arc.",
  q:"A2 receives a pass on the right wing and takes a long shot. Which official has primary three-point coverage at the release spot?",
  saw:"A2 releases from the right wing. Who covers this try?", a:1, who:"T",
  ex:"With Trail on the right, the right wing falls inside Trail’s portion of the arc. Trail has the angle to judge A2’s feet at release.",
  cover:"Trail has the right wing in this alignment.", ref:"Officials Manual, Three-Point Responsibilities (Crew of Three)",
  freeze:2400, at:[247,196], moves:{A2:[[0,225,207],[1000,247,196]],B2:[[0,210,230],[2200,235,217]]},
  ball:[[0,"A1"],[470,"A1"],[1080,"A2"],[1850,"A2"],[2400,192,268]], air:{A2:[[1510,0],[1850,1],[2400,.3]]},
  steps:[[0,"A2 steps out on the right."],[1080,"A2 gathers the pass."],[1850,"The shot leaves A2’s hand."],[2400,"Locate the release on the arc."]]
});
crewPlay(5008, "Watch the lane", {
  set:"Three-person crew. A1 keeps the ball above the free-throw line while A4 cuts into the lane.",
  q:"With team control in the frontcourt and the ball above the free-throw line extended, who has primary responsibility for the offensive player's three-second count in the lane?",
  saw:"A4 stays in the lane while the ball stays high. Who has the primary count?", a:0, who:"L",
  ex:"The ball stays above the free-throw line extended. From the end line, Lead has primary three-second responsibility for the offensive player in the lane.",
  cover:"Lead watches A4 while the outside officials cover perimeter action.", ref:"Officials Manual 5.3, Court Coverage",
  freeze:4200, at:[169,271], moves:{A4:[[0,213,297],[700,169,271],[4200,169,271]],B4:[[0,198,314],[830,156,295]]},
  ball:[[0,"A1"],[1200,"A1"],[1750,"A2"],[2900,"A2"],[3450,"A1"]],
  steps:[[0,"A4 cuts in from the right."],[700,"A4 reaches the lane."],[1750,"A2 catches the ball above the line."],[4200,"The ball stays high as A4 holds position."]]
});
crewPlay(5009, "Post entry", {
  set:"Three-person crew. Lead and Trail are on the left. Center is on the right, where the offense is settling.",
  officials:{L:[30,370],T:[22,145],C:[288,232]},
  q:"The post catches on the right block, and most players have settled below the free-throw line extended on Center’s side. What should Lead do?",
  saw:"The post catch is secure. What is Lead’s next move?",
  opts:["Rotate along the end line to Center’s side","Move out to Trail’s spot","Stay on the left and send Center across"], a:0, who:"L",
  ex:"The ball and the matchup have settled below the free-throw line extended on Center’s side. Lead rotates along the end line for an angle into the post. Center moves up and becomes the new Trail, and the old Trail slides down and becomes the new Center.",
  cover:"Lead starts the rotation. Center becomes the new Trail.", ref:"Officials Manual 2.1.30, Rotation",
  freeze:2600, at:[196,295], moves:{A2:[[0,232,187],[850,242,252]],B2:[[0,220,207],[900,227,277]],A4:[[0,213,297],[1800,196,295]],B4:[[0,198,314],[1850,179,313]],A1:[[0,164,152],[2550,207,242]],B1:[[0,168,179],[2550,191,260]]},
  ball:[[0,"A1"],[300,"A1"],[900,"A2"],[1480,"A2"],[2010,"A4"]],
  steps:[[0,"The offense shifts to the right."],[900,"A2 receives on the wing."],[2010,"A4 catches on the block."],[2600,"The offense remains on this side."]]
});
crewPlay(5010, "The weak-side drive", {
  set:"Three-person crew. A3 drives along the left wing while Lead and Trail stay on the right.",
  q:"A3 is closely guarded on the left wing in Center’s primary area. Which official takes the on-ball matchup here?",
  saw:"The matchup stays outside the lane on the left. Who is on-ball?", a:2, who:"C",
  ex:"A3 and the defender stay in Center’s primary coverage on the left. Center follows the space between them while partners cover their own matchups.",
  cover:"Center has the on-ball matchup on the weak-side wing.", ref:"Officials Manual 5.3, Court Coverage",
  freeze:2500, at:[56,245], moves:{A3:[[0,50,189],[1000,50,198],[2500,53,250]],B3:[[0,76,212],[1000,74,217],[2500,73,260]]},
  ball:[[0,"A1"],[300,"A1"],[850,"A3"]],
  steps:[[0,"A3 shows for the pass."],[850,"A3 receives on the left wing."],[1500,"The defender stays between A3 and the lane."],[2500,"The matchup remains on Center’s side."]]
});

crewPlay(5019, "Quick swing", {
  set:"Three-person crew. Lead and Trail are on the right. Center is on the left.",
  q:"The ball goes to A3 on the left, so Lead starts across to rotate. Before Lead gets past the lane, the ball swings right back to A2 on the right wing. What should Lead do?",
  saw:"The ball is back on the right. Lead is still in the lane area.",
  opts:["Finish the rotation to the left","Stop under the basket and wait","Back out and go back to the right"], a:2, who:"L",
  ex:"Lead doesn't have to finish a rotation if the ball is quickly reversed. The rotation isn't complete until Lead passes the far lane line, so Lead backs out to the right. Trail and Center stay where they are.",
  cover:"Lead decides. Center and Trail read Lead.", ref:"Officials Manual 2.1.30, Rotation",
  freeze:3000, at:[242,199], spots:{L:[260,370]},
  offMoves:{L:[[0,260,358],[1100,260,358],[2500,186,358],[3000,182,358]]},
  moves:{A1:[[0,164,152],[3000,160,156]],A3:[[0,51,206],[1000,46,222],[3000,46,222]],B3:[[0,73,228],[1000,70,238],[3000,76,232]],A5:[[0,89,321],[1400,104,300],[3000,104,304]],B5:[[0,112,302],[1400,126,318],[3000,128,320]],A2:[[0,232,187],[3000,242,199]],B2:[[0,212,209],[2100,200,216],[3000,222,220]]},
  ball:[[0,"A1"],[400,"A1"],[950,"A3"],[1700,"A3"],[2250,"A1"],[2400,"A1"],[2850,"A2"]],
  steps:[[0,"A1 has it up top."],[1100,"A3 has it on the left. Lead starts across."],[2250,"The ball comes back to A1. Lead isn't past the lane yet."],[3000,"A2 has it on the right. Lead can back out."]]
});
crewPlay(5020, "Trap up top", {
  view:[-8,-60],
  set:"Three-person crew. A1 is bringing the ball up on Center's side. Lead is down on the right end line.",
  officials:{L:[260,370],T:[278,-6],C:[12,168]},
  q:"A1 crosses half court on the left, and B1 and B2 trap A1 right there. Who takes the trap?",
  saw:"Two defenders are on A1, just past half court on the left.", a:2, who:"C",
  ex:"The trap is on Center's side near the division line, so Center moves up higher to take it. That leaves the left side low open, so Lead should start a rotation. If Lead doesn't go, Center drops back to a normal spot when the play allows.",
  cover:"Center moves up to the trap. Lead looks to rotate.", ref:"Officials Manual 2.1.30, Rotation",
  freeze:2600, at:[62,48], spots:{C:[14,70]},
  moves:{A1:[[0,104,-40],[700,92,-14],[1500,66,34],[2600,58,40]],B1:[[0,110,-10],[700,104,16],[1500,74,62],[2600,62,67]],B2:[[0,122,120],[900,116,94],[1700,104,52],[2100,90,42],[2600,84,38]],A2:[[0,212,70],[2600,206,98]],B3:[[0,196,102],[2600,178,112]],A3:[[0,48,176],[2600,52,160]],B5:[[0,74,186],[2600,80,170]],A4:[[0,206,206]],B4:[[0,186,190],[2600,170,178]],A5:[[0,104,224]]},
  ball:[[0,"A1"]],
  steps:[[0,"A1 brings it up on the left."],[700,"B1 stays with A1. B2 starts up."],[1700,"B2 gets there. It's a trap."],[2600,"The trap is on Center's side, near half court."]]
});
crewPlay(5021, "All the way in", {
  set:"Three-person crew. Lead and Trail are on the right. A3 has room on the left wing.",
  q:"A3 drives from the left wing all the way to the basket. B3 stays on A3's hip, and they bump at the rim. Who has this drive?",
  saw:"A3 and B3 come together at the rim.", a:2, who:"C",
  ex:"The drive started in Center's area, so Center takes it all the way to the basket. Center steps down with the play to keep the angle instead of handing it to Lead. Lead stays with the players in Lead's area.",
  cover:"Center, from the wing to the rim.", ref:"Officials Manual 2.1.44, Walk Down",
  freeze:2700, at:[133,304], spots:{C:[30,262]},
  moves:{A3:[[0,48,202],[900,48,202],[1700,84,256],[2700,124,310]],B3:[[0,74,214],[900,76,216],[1700,108,246],[2700,143,297]],A5:[[0,206,330],[2700,214,322]],B5:[[0,188,308],[2700,190,312]],A4:[[0,236,262],[2700,238,256]],B4:[[0,212,268],[2700,210,266]]},
  ball:[[0,"A1"],[250,"A1"],[750,"A3"]],
  steps:[[0,"A1 looks left."],[900,"A3 has it on the left wing, in Center's area."],[1700,"A3 goes by. B3 is on the hip."],[2700,"They bump at the rim. It's still Center's drive."]]
});
crewPlay(5022, "Shot from the right", {
  set:"Three-person crew. A2 is about to shoot from the right wing, in front of Trail.",
  q:"A2 shoots from the right and misses long. On the left block, A5 has inside position and B5 pushes from behind. Who has the first look at that push?",
  saw:"B5 gets the ball on the left block. A5 got moved.", a:2, who:"C",
  ex:"Center is primarily responsible for weak-side rebounding, and the left block is Center's side. Trail stays with the shooter first. Lead has the players on Lead's side of the lane.",
  cover:"Center, closing down when the shot goes up.", ref:"Officials Manual 2.1.9, Close Down",
  freeze:2700, at:[104,305], spots:{C:[34,256]},
  moves:{A2:[[0,246,192],[2700,244,196]],B2:[[0,224,208],[2700,216,222]],A5:[[0,92,300],[900,104,304],[1700,104,304],[2150,116,326],[2700,118,330]],B5:[[0,76,278],[1100,94,281],[1700,96,281],[2150,106,302],[2700,106,303]],A4:[[0,213,297],[2700,196,304]],B4:[[0,198,318],[2700,176,314]]},
  ball:[[0,"A1"],[200,"A1"],[600,"A2"],[1000,"A2"],[1700,150,346],[2150,110,300],[2700,"B5"]], air:{A2:[[750,0],[1000,1],[1350,0]],B5:[[1750,0],[2150,.9],[2700,.1]]},
  reach:[["B5","ball",1900,2600]],
  steps:[[0,"A1 finds A2 on the right."],[1000,"A2 shoots. A5 and B5 are on the left block."],[1700,"The shot misses long, to the left."],[2150,"B5 pushes A5 off the spot."],[2700,"B5 has the ball on Center's side."]]
});
crewPlay(5023, "Going the other way", {
  set:"Three-person crew. Lead and Trail are on the right. Center is on the left.",
  q:"B2 steals the pass up top and takes off for the other basket. What does Trail do?",
  saw:"B2 has the ball and a step on everybody.",
  opts:["Follow the ball as the new Trail","Get ahead of the play as the new Lead","Cross over as the new Center"], a:1, who:"T",
  ex:"Trail is the closest to the other end, so Trail gets out ahead and becomes the new Lead. The old Lead comes up behind the play as the new Trail. Center stays Center.",
  cover:"Trail becomes Lead. Lead becomes Trail. Center stays.", ref:"Officials Manual 2.1.43, Trail Moving to Lead",
  freeze:2100, at:[196,128],
  moves:{A1:[[0,128,158],[1200,130,160],[2100,150,140]],B1:[[0,130,188],[1200,132,188],[2100,140,166]],A2:[[0,246,190],[1200,244,186],[2100,222,158]],B2:[[0,218,206],[700,212,198],[1150,192,170],[2100,196,118]]},
  ball:[[0,"A1"],[700,"A1"],[1150,200,163],[1250,"B2"]],
  steps:[[0,"A1 looks for A2."],[700,"B2 jumps the passing lane."],[1250,"B2 has it."],[2100,"B2 is off to the other basket."]]
});
crewPlay(5024, "Full-court pressure", {
  view:[-8,-262],
  set:"Three-person crew. Team B is pressing after a basket. Three players from each team are in the backcourt.",
  officials:{L:[260,370],T:[262,-236],C:[12,-96]},
  q:"Team B presses with three defenders, so six players are in the backcourt. Everyone else is past half court. Trail is with the ball. Who helps Trail?",
  saw:"Six players are still in the backcourt.",
  opts:["Nobody, Trail has all six","Center","Lead, who runs back from the end line"], a:1, who:"C",
  ex:"Trail can work the backcourt alone when there are only a few players back there. With more than four, Center helps. Lead stays a little past the deepest offensive player, and only comes back to help sometimes.",
  cover:"Trail has the ball. Center helps with the other matchups.", ref:"Officials Manual 5.3, Court Coverage",
  freeze:2800, at:[62,-118],
  moves:{A1:[[0,168,-206],[900,164,-190],[2800,150,-186]],B1:[[0,162,-172],[900,156,-160],[2000,104,-154],[2800,86,-142]],A2:[[0,54,-170],[900,48,-156],[1500,50,-140],[2800,56,-122]],B2:[[0,74,-142],[900,70,-130],[1500,66,-112],[2800,60,-94]],A3:[[0,232,-130],[2800,222,-104]],B3:[[0,212,-104],[2800,196,-92]],A4:null,B4:null,A5:null,B5:null},
  ball:[[0,"A1"],[1000,"A1"],[1550,"A2"]],
  steps:[[0,"Three and three in the backcourt."],[1000,"A1 looks left to A2."],[1550,"A2 catches on Center's side."],[2800,"B1 and B2 close in on A2."]]
});
crewPlay(5025, "Halfway across", {
  set:"Three-person crew. Lead and Trail are on the right. The ball is going to the left.",
  q:"The ball goes to A3 on the left, and Lead starts to rotate. Lead is halfway across the lane when B5 grabs A5 on the left block. Who has the post?",
  saw:"B5 has hold of A5. Lead is in the middle of the lane, still moving.", a:0, who:"L",
  ex:"Lead still has the post while crossing the lane. Rotating doesn't mean taking your eyes off it. Lead works the post on the way over, then Center moves up to Trail and Trail slides down to Center once Lead gets past the far lane line.",
  cover:"Lead, all the way across.", ref:"Officials Manual 2.1.30, Rotation",
  freeze:2500, at:[104,312], spots:{L:[40,358],T:[22,145],C:[278,232]},
  offMoves:{L:[[0,260,358],[900,260,358],[2500,158,358]]},
  moves:{A3:[[0,51,206],[1000,46,218],[2500,46,220]],B3:[[0,73,228],[1000,68,240],[2500,68,242]],A5:[[0,110,284],[1200,98,302],[2500,94,304]],B5:[[0,132,296],[1200,118,318],[2500,113,322]]},
  ball:[[0,"A1"],[400,"A1"],[950,"A3"]], reach:[["B5","A5",1700,2500]],
  steps:[[0,"A1 has it up top."],[950,"A3 has it on the left. Lead starts across."],[1700,"B5 grabs A5 on the left block."],[2500,"Lead is halfway across and still has the post."]]
});
crewPlay(5026, "Toes on the line", {
  view:[-8,-86],
  set:"Three-person crew. A1 brings the ball up on Trail's side. Lead is down on the right end line.",
  officials:{L:[260,370],T:[278,-34],C:[12,138]},
  q:"A1 crosses half court on the right and picks up the dribble. B1 pressures, and A1 steps back onto the division line. Who rules on it?",
  saw:"A1's foot is back on the division line.", a:1, who:"T",
  ex:"Trail has the division line and the sideline on Trail's side. A1 had both feet and the ball in the frontcourt, so stepping back on the line is a backcourt violation. Center has the left sideline, and Lead has the end line.",
  cover:"Trail has the division line.", ref:"Officials Manual 5.3, Court Coverage", refs:["Rule 9-9"],
  freeze:2800, at:[222,16], signal:25, signalName:"Backcourt violation",
  moves:{A1:[[0,216,-62],[900,218,-16],[1500,220,40],[2000,222,42],[2800,222,16]],B1:[[0,206,-22],[900,208,26],[1500,214,74],[2000,218,72],[2800,218,46]],A2:[[0,140,40],[2800,128,70]],B2:[[0,150,70],[2800,140,96]],A3:[[0,50,80],[2800,46,104]],B3:[[0,76,96],[2800,74,120]],A4:[[0,232,150],[2800,238,170]],B4:[[0,212,166],[2800,216,188]],A5:[[0,110,176],[2800,106,184]],B5:null},
  ball:[[0,"A1"]],
  steps:[[0,"A1 brings it up on the right."],[1500,"A1 is all the way across. Both feet and the ball."],[2000,"A1 picks up the dribble. B1 pressures."],[2800,"A1 steps back onto the division line."]]
});

/* ---------- drawing ---------- */
var NS = "http://www.w3.org/2000/svg", W = 316, H = 292, uid = 0;
function el(n, a, p){ var e = document.createElementNS(NS, n); for(var k in a) e.setAttribute(k, a[k]); if(p) p.appendChild(e); return e; }
function esc(s){ return String(s).replace(/[&<>"]/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]; }); }

function court(svg, view, id, height){
  var d = el("defs", {}, svg);
  var pat = el("pattern", {id:id+"w", width:28, height:140, patternUnits:"userSpaceOnUse"}, d);
  el("rect", {width:28, height:140, fill:"#DDA868"}, pat);
  el("rect", {x:7, width:7, height:140, fill:"#D7A05E"}, pat);
  el("rect", {x:21, width:7, height:140, fill:"#E2B075"}, pat);
  el("path", {d:"M0 0V140M7 0V140M14 0V140M21 0V140M0 30H7M7 95H14M14 55H21M21 120H28", stroke:"#A8733A", "stroke-width":.5, opacity:.55, fill:"none"}, pat);
  var glow = el("radialGradient", {id:id+"g", cx:"50%", cy:"42%", r:"75%"}, d);
  el("stop", {offset:"0%", "stop-color":"#fff", "stop-opacity":.2}, glow);
  el("stop", {offset:"60%", "stop-color":"#fff", "stop-opacity":0}, glow);
  el("stop", {offset:"100%", "stop-color":"#2A1505", "stop-opacity":.32}, glow);
  el("rect", {x:view[0], y:view[1], width:W, height:height || H, fill:"#1F2C34"}, svg);
  el("rect", {x:10, y:-350, width:280, height:720, fill:"url(#"+id+"w)"}, svg);
  var g = el("g", {fill:"none", stroke:"#fff", "stroke-width":2.4}, svg);
  el("rect", {x:110, y:230, width:80, height:140, fill:"#B8480F"}, g);
  el("circle", {cx:150, cy:10, r:46, fill:"#B8480F"}, g);
  el("rect", {x:10, y:-350, width:280, height:720}, g);
  el("path", {d:"M10 10H290", "stroke-width":3.4}, g);
  el("path", {d:"M34 370V306A116 116 0 0 1 266 306V370"}, g);
  el("path", {d:"M110 230A40 40 0 0 1 190 230"}, g);
  el("path", {d:"M110 230A40 40 0 0 0 190 230", "stroke-dasharray":"6 5", opacity:.75}, g);
  el("path", {d:"M10 145H28M290 145H272"}, g);
  el("rect", {x:view[0], y:view[1], width:W, height:height || H, fill:"url(#"+id+"g)"}, svg);
  if(view[1] < 0){
    [["BACKCOURT",0],["FRONTCOURT",27]].forEach(function(t){
      el("text", {x:20, y:t[1], fill:"#5B3410", "font-size":11, "font-weight":700, "letter-spacing":1, "font-family":"Oswald,sans-serif"}, svg).textContent = t[0];
    });
  }
  el("path", {d:"M130 362H170", stroke:"#fff", "stroke-width":4, "stroke-linecap":"round"}, svg);
  el("circle", {cx:150, cy:350, r:8.5, fill:"none", stroke:"#F4581C", "stroke-width":3}, svg);
}
function ballMark(p){
  var b = el("g", {}, p);
  el("circle", {r:6.4, fill:"#F58A2C", stroke:"#2A1505", "stroke-width":1.5}, b);
  el("path", {d:"M-6 0H6M0 -6V6", stroke:"#2A1505", "stroke-width":.9}, b);
  return b;
}
function token(name, p){
  var a = name.charAt(0) === "A", g = el("g", {}, p), t = {g:g};
  t.sh = el("ellipse", {rx:12, ry:11, fill:"#2A1505", opacity:.35}, g);
  t.b = el("g", {}, g);
  t.arms = el("g", {opacity:0}, t.b);
  el("circle", {cx:-10, cy:-9, r:4.4, fill:"#C9D6DF", stroke:"#14181A", "stroke-width":1.2}, t.arms);
  el("circle", {cx:10, cy:-9, r:4.4, fill:"#C9D6DF", stroke:"#14181A", "stroke-width":1.2}, t.arms);
  el("circle", {r:12, fill:a ? "#fff" : "#173A5E", stroke:a ? "#14181A" : "#fff", "stroke-width":1.8}, t.b);
  el("text", {y:4, "text-anchor":"middle", "font-size":11, "font-weight":700, fill:a ? "#14181A" : "#fff", "font-family":"Oswald,'Arial Narrow',sans-serif"}, t.b).textContent = name;
  return t;
}
function drawOfficial(parent, x, y, label, focus){
  var g = el("g", {transform:"translate("+x+" "+y+")", "data-official-badge":""}, parent);
  if(focus) el("circle", {r:19, fill:"none", stroke:"#FFE27A", "stroke-width":3}, g);
  el("circle", {r:13, fill:"#fff", stroke:"#14181A", "stroke-width":2}, g);
  // End each stripe at the inside of the circular outline. This keeps the
  // badge self-contained in saved images and repeated quiz illustrations.
  el("path", {d:"M-10 -7V7 M-4 -11.6V11.6 M4 -11.6V11.6 M10 -7V7", fill:"none", stroke:"#14181A", "stroke-width":3}, g);
  if(label){
    el("circle", {r:7.6, fill:"#14181A"}, g);
    var text = el("text", {y:4, "text-anchor":"middle", "font-size":11, "font-weight":700,
      fill:"#fff", stroke:"#14181A", "stroke-width":2, "paint-order":"stroke", "font-family":"Arial,sans-serif"}, g);
    text.textContent = label;
  }
  return g;
}
/* value of a [[t, ...nums]] track at time t, eased between points */
function at(track, t){
  var a = track[0];
  if(t <= a[0]) return a.slice(1);
  for(var i = 1; i < track.length; i++){
    var b = track[i];
    if(t <= b[0]){
      var k = (t - a[0]) / (b[0] - a[0]);
      return a.slice(1).map(function(v, n){ return v + (b[n+1] - v) * k; });
    }
    a = b;
  }
  return a.slice(1);
}
function scene(svg, play, id, withOfficials){
  svg.setAttribute("viewBox", play.view[0]+" "+play.view[1]+" "+W+" "+H);
  court(svg, play.view, id);
  var spots = el("g", {opacity:0}, svg), refs = {};
  Object.keys(play.spots || {}).forEach(function(k){
    var g = el("g", {transform:"translate("+play.spots[k][0]+" "+play.spots[k][1]+")"}, spots);
    el("circle", {r:13, fill:"#fff", "fill-opacity":.88, stroke:"#B8480F", "stroke-width":2.4, "stroke-dasharray":"4 3"}, g);
    el("text", {y:4, "text-anchor":"middle", "font-size":11, "font-weight":700, fill:"#B8480F", "font-family":"Arial,sans-serif"}, g).textContent = k;
  });
  if(withOfficials) Object.keys(play.officials).forEach(function(k){ refs[k] = drawOfficial(svg, play.officials[k][0], play.officials[k][1], k, play.crew === 2 && k === play.who); });
  var ring = el("circle", {r:22, fill:"none", stroke:"#FFE27A", "stroke-width":4, opacity:0}, svg);
  var layer = el("g", {}, svg), tk = {};
  Object.keys(play.moves).sort(function(a, b){ return (play.air[a]?1:0) - (play.air[b]?1:0); }).forEach(function(n){ tk[n] = token(n, layer); });
  var ball = ballMark(svg);
  var arms = (play.reach || []).map(function(a){
    var g = el("g", {opacity:0}, svg), b = a[0].charAt(0) === "B";
    return {a:a, g:g, l1:el("line", {stroke:b ? "#fff" : "#14181A", "stroke-width":8, "stroke-linecap":"round"}, g), l2:el("line", {stroke:b ? "#173A5E" : "#fff", "stroke-width":5, "stroke-linecap":"round"}, g), h:el("circle", {r:4.6, fill:"#C9D6DF", stroke:"#14181A", "stroke-width":1.3}, g)};
  });
  var count = el("g", {opacity:0}, svg);
  el("circle", {r:13, fill:"#14181A", stroke:"#FFE27A", "stroke-width":2}, count);
  var countT = el("text", {y:5, "text-anchor":"middle", "font-size":14, "font-weight":700, fill:"#FFE27A", "font-family":"Oswald,sans-serif"}, count);
  function hand(n, t){ var p = at(play.moves[n], t), z = play.air[n] ? at(play.air[n], t)[0] : 0; return [p[0]+11+3*z, p[1]-9-9*z]; }
  function ballAt(t){
    var B = play.ball, i = 0;
    while(i < B.length-1 && t >= B[i+1][0]) i++;
    var a = B[i], b = B[i+1];
    function pt(k, tt){ return typeof k[1] === "string" ? hand(k[1], tt) : [k[1], k[2]]; }
    if(!b || (typeof a[1] === "string" && a[1] === b[1])) return pt(a, t);
    var k = (t - a[0]) / (b[0] - a[0]), p = pt(a, a[0]), q = pt(b, b[0]);
    return [p[0]+(q[0]-p[0])*k, p[1]+(q[1]-p[1])*k];
  }
  return {
    draw:function(t){
      Object.keys(tk).forEach(function(n){
        var p = at(play.moves[n], t), z = play.air[n] ? at(play.air[n], t)[0] : 0, k = tk[n];
        k.g.setAttribute("transform", "translate("+p[0].toFixed(1)+" "+p[1].toFixed(1)+")");
        k.sh.setAttribute("transform", "translate("+(1.5+7*z)+" "+(2.5+11*z)+")");
        k.b.setAttribute("transform", "translate(0 "+(-6*z)+") scale("+(1+.24*z)+")");
        k.arms.setAttribute("opacity", (play.arms && play.arms.indexOf(n) > -1 && z > .1) ? 1 : 0);
      });
      Object.keys(play.offMoves || {}).forEach(function(n){ if(refs[n]){ var o = at(play.offMoves[n], t); refs[n].setAttribute("transform", "translate("+o[0].toFixed(1)+" "+o[1].toFixed(1)+")"); } });
      var b = ballAt(t);
      ball.setAttribute("transform", "translate("+b[0].toFixed(1)+" "+b[1].toFixed(1)+")");
      arms.forEach(function(r){
        var on = t >= r.a[2] && t <= r.a[3]; r.g.setAttribute("opacity", on ? 1 : 0); if(!on) return;
        var z = play.air[r.a[0]] ? at(play.air[r.a[0]], t)[0] : 0, p = at(play.moves[r.a[0]], t), q = r.a[1] === "ball" ? b : at(play.moves[r.a[1]], t);
        var y = p[1] - 6*z, dx = q[0]-p[0], dy = q[1]-y, d = Math.sqrt(dx*dx+dy*dy) || 1, ux = dx/d, uy = dy/d, s = Math.min(12+2*z, d-2), e = Math.max(s, d - (r.a[1] === "ball" ? 5 : 9));
        [r.l1, r.l2].forEach(function(l){ l.setAttribute("x1", p[0]+ux*s); l.setAttribute("y1", y+uy*s); l.setAttribute("x2", p[0]+ux*e); l.setAttribute("y2", y+uy*e); });
        r.h.setAttribute("cx", p[0]+ux*e); r.h.setAttribute("cy", y+uy*e);
      });
    },
    spots:function(on){ spots.setAttribute("opacity", on ? 1 : 0); },
    ring:function(on){ ring.setAttribute("cx", play.at[0]); ring.setAttribute("cy", play.at[1]); ring.setAttribute("opacity", on ? 1 : 0); if(on) svg.insertBefore(ring, ball); },
    count:function(t, on){
      if(!on || !play.count || t < play.count[1]){ count.setAttribute("opacity", 0); return; }
      var p = at(play.moves[play.count[0]], t);
      count.setAttribute("transform", "translate("+(p[0]+24)+" "+(p[1]+16)+")");
      countT.textContent = Math.floor((t - play.count[1]) / 1000);
      count.setAttribute("opacity", 1);
    }
  };
}

/* ---------- whistle (made in the browser, off until someone turns it on) ---------- */
var SOUND_KEY = "whistleLogicPlaySound", ac = null;
function soundOn(){ try{ return localStorage.getItem(SOUND_KEY) === "1"; }catch(e){ return false; } }
function setSound(v){ try{ localStorage.setItem(SOUND_KEY, v ? "1" : "0"); }catch(e){ /* won't be remembered */ } soundNow = v; }
var soundNow = soundOn();
function wake(){ if(!soundNow) return; try{ ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if(ac.state === "suspended") ac.resume(); }catch(e){ ac = null; } }
function whistle(){
  if(!soundNow || !ac) return;
  try{
    var t = ac.currentTime, g = ac.createGain(), lfo = ac.createOscillator(), depth = ac.createGain();
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.16, t+.02); g.gain.setValueAtTime(.16, t+.34); g.gain.exponentialRampToValueAtTime(.0001, t+.45);
    lfo.frequency.value = 38; depth.gain.value = 130; lfo.connect(depth); lfo.start(t); lfo.stop(t+.5);
    [2350, 2790].forEach(function(f){ var o = ac.createOscillator(); o.type = "triangle"; o.frequency.value = f; depth.connect(o.frequency); o.connect(g); o.start(t); o.stop(t+.5); });
    g.connect(ac.destination);
  }catch(e){ /* no sound, the freeze still shows */ }
}

function reduced(){ return !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches); }
var ICON = {
  play:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="currentColor"/></svg>',
  again:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.2-5.1M5 4v4.5h4.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};

/* mount(host, play, {cite, onAnswer(correct, idx), onNext, nextLabel, stopped()}) */
function mount(host, play, o){
  o = o || {};
  var id = "wp"+(++uid), frame = 0, t = 0, seen = false, answered = false, step = -1, dead = false;
  host.innerHTML = '<div class="wp">'
    + '<div class="wp-court"><svg role="img" aria-label="'+esc(play.set)+'"></svg>'
    +   '<button type="button" class="wp-big">'+ICON.play+'<span>'+(reduced() ? "Step through the play" : "Watch the play")+'</span></button>'
    + '</div>'
    + '<div class="wp-bar"><p class="wp-set" aria-live="polite"></p>'
    +   '<button type="button" class="wp-snd"></button></div>'
    + '<div class="wp-tools" hidden></div><div class="wp-opts" hidden></div><div class="wp-rule" hidden tabindex="-1"></div></div>';
  var $ = function(s){ return host.querySelector(s); };
  var root = $(".wp"), big = $(".wp-big"), line = $(".wp-set"), tools = $(".wp-tools"), opts = $(".wp-opts"), rule = $(".wp-rule"), snd = $(".wp-snd");
  var sc = scene($("svg"), play, id, true);
  sc.draw(0); line.textContent = play.set;

  function sndLabel(){ snd.textContent = soundNow ? "Whistle on" : "Whistle off"; snd.setAttribute("aria-pressed", soundNow); }
  sndLabel();
  snd.addEventListener("click", function(){ setSound(!soundNow); wake(); sndLabel(); whistle(); });

  function caption(s){ if(s) line.textContent = s; }
  function stop(){ cancelAnimationFrame(frame); frame = 0; }
  function run(speed, study){
    stop(); wake(); t = 0; step = -1; big.hidden = true; root.classList.remove("wp-froze"); sc.ring(false); sc.spots(false); caption("");
    tools.hidden = true; opts.classList.add("wp-wait");
    if(!answered) line.textContent = "Watch for the whistle.";
    var last = null, hold = 0;
    frame = requestAnimationFrame(function tick(now){
      if(dead || !host.isConnected) return;
      if(last === null) last = now;
      var d = Math.min(now - last, 60); last = now;
      if(hold > 0) hold -= d; else t = Math.min(play.freeze, t + d*speed);
      sc.draw(t);
      if(study){
        for(var i = play.steps.length-1; i >= 0; i--) if(t >= play.steps[i][0]){ if(i !== step){ step = i; caption(play.steps[i][1]); hold = i && i < play.steps.length-1 ? 700 : 0; } break; }
        sc.count(t, true);
      }
      if(t < play.freeze || hold > 0) frame = requestAnimationFrame(tick);
      else froze(study);
    });
  }
  function froze(study){
    stop(); t = play.freeze; sc.draw(t); whistle(); root.classList.add("wp-froze");
    if(study) sc.ring(true);
    ready();
  }
  function ready(){
    seen = true;
    sc.spots(answered);
    if(!answered){ line.textContent = play.saw; if(opts.hidden) showOpts(); }
    opts.classList.remove("wp-wait"); showTools();
  }
  function goStep(i){
    stop(); big.hidden = true; step = i; t = play.steps[i][0]; sc.draw(t);
    /* before the call, the still frames carry only the picture: a caption could tip the answer */
    caption(answered ? play.steps[i][1] : "Frame "+(i+1)+" of "+play.steps.length);
    sc.count(t, answered); sc.ring(answered && i === play.steps.length-1); sc.spots(answered && i === play.steps.length-1);
    if(i === play.steps.length-1) ready(); else { tools.hidden = false; toolStep(); }
  }
  function toolStep(){
    tools.innerHTML = "";
    btn("Back a frame", step <= 0, function(){ goStep(step-1); });
    btn("Next frame", step >= play.steps.length-1, function(){ goStep(step+1); });
  }
  function btn(label, off, fn, icon){
    var b = document.createElement("button"); b.type = "button"; b.className = "wp-tool"; b.disabled = !!off;
    b.innerHTML = (icon || "")+"<span>"+label+"</span>"; b.addEventListener("click", fn); tools.appendChild(b);
  }
  function showTools(){
    tools.innerHTML = ""; tools.hidden = false;
    if(!reduced()) btn("Watch again", false, function(){ run(1, false); }, ICON.again);
    if(answered && !reduced()) btn("Half speed", false, function(){ run(.5, true); }, ICON.again);
    btn("Step through", false, function(){ goStep(0); });
  }
  function showOpts(){
    opts.hidden = false;
    opts.innerHTML = '<h3>What\u2019s your call?</h3>' + play.opts.map(function(x, i){
      return '<button type="button" class="opt" data-i="'+i+'"><span class="opt-body"><span class="opt-text">'+esc(x)+'</span></span></button>'; }).join("");
  }
  opts.addEventListener("click", function(e){
    var b = e.target.closest(".opt"); if(!b || answered || !seen || opts.classList.contains("wp-wait")) return;
    answered = true;
    var pick = +b.getAttribute("data-i"), ok = pick === play.a;
    Array.prototype.forEach.call(opts.querySelectorAll(".opt"), function(x, i){
      x.disabled = true;
      var mark = i === play.a ? "correct" : (i === pick ? "incorrect" : "");
      x.classList.add(mark || "dim");
      if(mark){ var s = document.createElement("span"); s.className = "opt-mark opt-mark-"+mark; s.textContent = mark === "correct" ? "\u2713 Correct" : "\u2717 Your call"; x.querySelector(".opt-body").appendChild(s); }
    });
    var cites = [play.ref].concat(play.refs).map(function(r){ return o.cite ? o.cite(r) : esc(r); }).join(" &middot; ");
    var sig = play.signal ? '<figure><img src="signal-'+play.signal+'.jpg" alt="Official signal: '+esc(play.signalName)+'" loading="lazy"><figcaption>'+esc(play.signalName)+'</figcaption></figure>' : "";
    rule.innerHTML = '<div class="wp-verdict '+(ok ? "ok" : "no")+'">'+(ok ? "Good call" : "Not this one")+'<span>'+esc(play.opts[play.a])+'</span></div>'
      + '<div class="wp-why'+(sig ? " has-sig" : "")+'">'+sig+'<p>'+esc(play.ex + (play.spots ? " The dashed circles show where the officials go." : ""))+'</p></div>'
      + '<dl><dt>Rule</dt><dd class="cite">'+cites+'</dd><dt>Who has it</dt><dd>'+esc(play.cover)+'</dd></dl>'
      + (o.onNext ? '<button type="button" class="btn-primary wp-next">'+esc(o.nextLabel || "Next play")+'</button>' : "");
    rule.hidden = false; line.textContent = play.saw; sc.ring(true); sc.spots(true); showTools();
    var nx = $(".wp-next"); if(nx) nx.addEventListener("click", o.onNext);
    if(o.onAnswer) o.onAnswer(ok, pick);
    var smooth = reduced() ? "auto" : "smooth";
    setTimeout(function(){ if(!dead && host.isConnected){ var r = $(".wp-tools"); r.scrollIntoView({block:"start", behavior:smooth}); rule.focus({preventScroll:true}); } }, 350);
  });
  big.addEventListener("click", function(){ if(reduced()) goStep(0); else run(1, false); });
  return { destroy:function(){ dead = true; stop(); host.innerHTML = ""; } };
}
function thumb(svg, play){ svg.setAttribute("aria-hidden", "true"); scene(svg, play, "wt"+(++uid), false).draw(play.steps[1][0]); }

var crewSize = 2;
try { if(localStorage.getItem("whistleLogicCrew") === "3") crewSize = 3; } catch(e) {}
function reflectCrew(){
  if(!document.getElementById("crewTestBtn")) return;   // the sign-up page has no crew switch
  document.querySelectorAll(".crew-switch [data-crew]").forEach(function(button){
    button.setAttribute("aria-pressed", String(Number(button.dataset.crew) === crewSize));
  });
  document.querySelectorAll("[data-crew-presets]").forEach(function(group){
    group.hidden = Number(group.dataset.crewPresets) !== crewSize;
  });
  document.getElementById("crewTestBtn").textContent = "Start " + crewSize + "-person play test";
}
function setCrew(size){
  if(size === crewSize) return;
  crewSize = size;
  try { localStorage.setItem("whistleLogicCrew", String(crewSize)); } catch(e) {}
  reflectCrew();
  document.dispatchEvent(new Event("crewchange"));
}
document.querySelectorAll(".crew-switch").forEach(function(control){
  control.addEventListener("click", function(event){
    var button = event.target.closest("[data-crew]");
    if(button) setCrew(Number(button.dataset.crew));
  });
});
window.WLCrew = {size:function(){ return crewSize; }, set:setCrew};
reflectCrew();
window.WL_PLAYS = PLAYS;
// Clip the shared hardwood artwork to the playable area of a training diagram.
function drawFloor(svg){
  var id = "wf"+(++uid);
  var floor = el("g", {"aria-hidden":"true", "pointer-events":"none"});
  var clip = el("clipPath", {id:id+"clip"}, floor);
  el("rect", {x:10,y:10,width:280,height:360}, clip);
  court(el("g", {"clip-path":"url(#"+id+"clip)"}, floor), [0,0], id, 380);
  svg.insertBefore(floor, svg.firstChild);
}
/* a silent, repeating play for the sign-up page; a still frame under reduced motion */
function loop(svg, play){
  var sc = scene(svg, play, "wl"+(++uid), true), t = 0, last = 0;
  sc.draw(reduced() ? play.freeze : 0);
  if(reduced()) return;
  requestAnimationFrame(function tick(now){
    if(!svg.isConnected) return;
    t += last ? Math.min(now - last, 60) : 0; last = now;
    if(t > play.freeze + 1500) t = -500;
    sc.draw(Math.max(0, Math.min(t, play.freeze))); sc.ring(t > play.freeze);
    requestAnimationFrame(tick);
  });
}
window.WLPlayer = { mount:mount, thumb:thumb, drawFloor:drawFloor, drawOfficial:drawOfficial, loop:loop };
})();
