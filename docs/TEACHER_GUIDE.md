# Teacher's guide

**Cell Field Trip in a middle school life science unit on cells (NGSS MS-LS1)**

Grades 6 to 8 · two class periods, with an optional third · one computer for every one or two students

## At a glance

| | |
|---|---|
| **What it is** | A game in which students ride through an animal cell, photograph its organelles, and use the photos to train a robot (a real image classifier) to name them. |
| **Where it fits** | In a unit on cell structure and function, after students know that living things are made of cells, and before or alongside direct teaching of the organelles. |
| **NGSS** | Supports **MS-LS1-2** (develop and use a model of the cell). See [what it covers and what it does not](#standards). |
| **Also good for** | A first lesson on how machines learn from data, and why the quality of the data matters. |
| **One game** | 8 to 10 minutes: 3 for the trip, the rest in the lab. Students can play two or three times in a period. |
| **Reading level** | Short on-screen sentences in plain language. Every organelle is described by what it looks like before it is named. |
| **Set-up** | Download it from the [website](https://devanwaltonai-blip.github.io/cell-field-trip/#download) and follow the [installation guide](INSTALL.md). No accounts, and no internet once it is on the computer. |
| **How to play** | [How to play](HOW_TO_PLAY.md), with a [two-minute video](media/how-to-play.mp4) you can show the class. |

## Why a game about photographing cells

Most students meet organelles as a labeled diagram and a list of jobs to memorise. The standard asks for more than that: students should be able to use a model to explain how the parts of a cell contribute to what the whole cell does.

The game gives them three things a diagram does not.

1. **They have to look.** To photograph a rough ER they have to find it, tell it from the smooth ER beside it, and frame it. Naming comes second, in the lab, from what it looked like.
2. **The parts do their jobs in front of them.** Sugar tossed at a mitochondrion is burned for energy. A ping makes the nucleus send out instructions and the Golgi ship packages. A lysosome chases down a scrap. Function is something they saw happen, and can cite as evidence.
3. **They teach someone else.** Pip knows nothing they do not show it. Sorting their own photos under the right names, and then watching Pip succeed or fail on a test, is retrieval practice with a reason to care.

## Standards

### Next Generation Science Standards

**[MS-LS1-2](https://www.nextgenscience.org/pe/ms-ls1-2-molecules-organisms-structures-and-processes)**: “Develop and use a model to describe the function of a cell as a whole and ways the parts of cells contribute to the function.”

| Dimension | In the standard | In the game and these lessons |
|---|---|---|
| **Science and engineering practice** | Developing and Using Models | The game is a model of a cell that students use to gather evidence. In lesson 2 they build their own model and say where the game's model falls short. |
| **Disciplinary core idea** | LS1.A Structure and Function: special structures within cells are responsible for particular functions, and the cell membrane forms the boundary that controls what enters and leaves. | Eight organelles each shown with its structure and its job. The trip begins by entering through a channel protein in the membrane. |
| **Crosscutting concept** | Structure and Function | Each part's shape is tied to what it does: the folds inside a mitochondrion, the ribosome-studded sheets of rough ER, the stacked Golgi with vesicles budding off. |

**Read this before you plan your assessment.** The game does not line up with MS-LS1-2 exactly, and it is better to know where.

- **It is an animal cell.** The standard's clarification statement names the nucleus, chloroplasts, mitochondria, cell membrane and cell wall. The game has the nucleus, mitochondria and cell membrane. It has **no chloroplasts and no cell wall**, because animal cells do not. You will need a plant cell lesson alongside it. Comparing the two makes a good follow-up (see [Extensions](#extensions)).
- **It goes further than the standard assesses.** The assessment boundary keeps structure-and-function questions to the cell wall and cell membrane, asks about the other organelles only for their part in the whole cell, and leaves out biochemistry. Rough and smooth ER, the Golgi apparatus, lysosomes, centrioles and vacuoles are in the game because most middle school textbooks and many state standards include them, and because they make the cell work as a system. Treat them as enrichment. Check your own state's standards for which organelles your students are responsible for.
- **A game is not an assessment.** Playing it shows students a model. The evidence that they have met the standard is the model they make and explain afterward (lesson 2).

It also touches two neighboring expectations without fully addressing either: **[MS-LS1-1](https://www.nextgenscience.org/pe/ms-ls1-1-molecules-organisms-structures-and-processes)** (living things are made of cells), since the whole trip takes place inside one cell of a larger animal, and **[MS-LS1-3](https://www.nextgenscience.org/pe/ms-ls1-3-molecules-organisms-structures-and-processes)** (the body as a system of interacting subsystems), as an analogy: the cell is itself a system of interacting parts.

### Computer science and AI (optional lesson 3)

The lab is a small, honest machine learning experiment, so the game can also serve a computer science or digital literacy goal.

- **CSTA K–12 Computer Science Standards (2017), grades 6–8.** 2-DA-08: “Collect data using computational tools and transform the data to make it more useful and reliable.” 2-DA-09: “Refine computational models based on the data they have generated.” 2-IC-21: “Discuss issues of bias and accessibility in the design of existing technologies.” CSTA has since revised its standards, and states adopt their own versions, so check the numbering your state uses.
- **[AI4K12 Five Big Ideas in AI](https://ai4k12.org/)**, Big Idea 3, Learning: “Computers can learn from data.”

## Before the lesson

- [ ] Install the game on your own computer and play it once all the way through ([installation guide](INSTALL.md)).
- [ ] Put the game on the student computers: on Windows, copy the unzipped folder to each one; on a Mac, copy the downloaded file and install it on each. **Try it on one student computer first.** The game has not been tested on low-powered laptops; if the picture stutters, set **Picture: Low** on the title screen.
- [ ] Mice, if you have them. Aiming and zooming with a trackpad works but is harder. The arrow keys and **Q**/**E** also work.
- [ ] Headphones, or have students press **M** to turn the sound off.
- [ ] Print the [field notes sheet](#field-notes-sheet), one per student.
- [ ] Decide on pairs. Pairs work well: a **pilot** on the mouse and a **spotter** who watches the mission list and calls out what is still needed. Swap for the second game.

**A note on flashing light.** The camera flash and the sonar ping each briefly brighten the whole screen. If a student is sensitive to flashing light, have them be the spotter in a pair rather than the pilot, or skip the sonar.

**Privacy.** The game has no accounts and makes no network connections. It does not use the camera or microphone: the “photos” are pictures of the game's own scene. It saves the best score, the picture setting and the sound setting on the computer, and nothing else.

## Lesson 1 · Explore: a trip through the cell

*One class period (45 to 50 minutes)*

**Students will be able to** identify organelles of an animal cell by their structure, and describe the function of each using something they observed.

| Time | What happens |
|---|---|
| 5 min | **Engage.** Ask: *“Your body is made of trillions of cells. If you could shrink small enough to go inside one, what do you think you would see?”* Take a few answers and write them up. Do not correct them yet. |
| 3 min | **Set the task.** Show the [overview video](media/how-to-play.mp4), or play the first minute yourself on the projector. Hand out the field notes sheet. The job: come back with three good photos of each organelle, and notes on what each one looked like and what it did. |
| 10 min | **Game 1.** Students play through once, trip and lab. Do not pre-teach the names. The game describes each part by its looks first (“an orange bean”, “golden pancakes”) and names it when it is photographed. |
| 7 min | **Field notes.** Students fill in the *looks like* column from memory and from the lab's **Field guide** button. Then ask: *“Which organelles did you see doing something? What did they do?”* |
| 10 min | **Game 2.** This time with a purpose: get at least three reactions (sugar with **F**, sonar with **R**) and write down what each organelle did. Pairs swap pilot and spotter. |
| 10 min | **Explain.** Build a class chart: organelle, structure, function, **evidence from the trip**. Push for the evidence: *“How do you know the mitochondrion has to do with energy?”* (“When we fed it sugar it lit up and Pip said it burns sugar for energy.”) Return to the predictions from the start of class and revise them. |

**Listen for** the difference between naming and explaining. “That's the Golgi” is naming. “The Golgi packs proteins into bubbles and sends them to the membrane, we saw them fly off” is explaining.

## Lesson 2 · Explain: the cell as a system

*One class period*

**Students will be able to** develop a model that shows how the parts of a cell work together, and evaluate the strengths and limits of a model.

| Time | What happens |
|---|---|
| 5 min | **Recall.** Without notes, pairs list as many organelles and jobs as they can in two minutes. Check against the class chart. |
| 15 min | **Follow one protein.** The game shows one story from end to end, and it is the best way into “the cell as a whole.” Ask students to put these in order, using what they saw: the **nucleus** sends out a message (the pink ribbons from its pores) → **ribosomes** on the **rough ER** read the message and build a protein → the **Golgi apparatus** packs the protein into a vesicle → a **motor protein** carries the vesicle along the cell skeleton → it reaches the **cell membrane**. Then ask what powers all of it (**mitochondria**) and what clears up worn-out parts (**lysosomes**). Draw it as a flow chart on the board. |
| 15 min | **Make a model.** Each student draws their own model of the cell as a system: not a labeled diagram, but one with arrows showing what passes between parts, and a sentence for each arrow. A sentence frame helps: *“The ____ helps the cell ____ by ____. Without it, ____.”* |
| 10 min | **Critique the game's model.** Every model leaves things out or gets them wrong on purpose. In pairs: name two things the game's cell probably gets right and two ways it is not like a real cell. Share out, using the [list below](#where-the-game-is-not-like-a-real-cell). |
| 5 min | **[Exit ticket](#exit-ticket).** |

## Lesson 3 (optional) · Elaborate: how does Pip learn?

*One class period. Works as a science lesson on fair tests, or as a computer science lesson on machine learning.*

**Students will be able to** explain that a machine learning model learns from examples, and show with a fair test that the quality of the examples changes how well it learns.

**The question:** *Pip is not programmed to know what a nucleus is. So how does it know?*

Explain in two minutes: Pip is shown examples with labels. It guesses, checks the label, and adjusts itself a little, forty times over. Nothing about cells is built in. Whatever Pip ends up knowing came from the photos and the labels the student gave it. Then the test uses pictures Pip has never seen, because recognizing the exact photos it studied would prove nothing.

Each group runs **one** of these experiments and reports to the class. First they play a careful game as a baseline and write down Pip's score out of 16. Then they change one thing.

| Experiment | Change one thing | Prediction to make first | What tends to happen |
|---|---|---|---|
| **A · Careless photos** | Take every photo without zooming, with the organelle small and off to one side. Label them all correctly. | Will Pip do better, worse, or the same? Why? | Pip does much worse. The report card says the photos were small. |
| **B · Wrong labels** | Take good photos, but in the lab file every third one under the wrong name on purpose. | Which organelles will Pip get wrong? | Pip learns the mistakes. The report card shows the mislabeled photos. |
| **C · A missing organelle** | Take good photos of everything except two organelles. Do not photograph those at all. | What will Pip say when the test shows one of the missing ones? | It guesses something it does know, sometimes confidently. It cannot answer “I have never seen this.” |

In our own scripted test games, three careful photos of every organelle got Pip 16 out of 16; one small, off-center photo of each with a third of them mislabeled got 4 out of 16; and careful photos of only half the organelles got 7 out of 16. Your students' numbers will differ from game to game, which is itself worth a conversation about repeating trials.

**Discussion**

- *What was the only thing your group changed? What did you keep the same?* (A fair test.)
- *Compare the last number on Pip's practice chart with its test score. Why can they be so different?* (It practices on the photos it was given. The test is whether it learned the organelle or just those photos.)
- *In experiment C, Pip was sure about an answer that was wrong. Where have you seen technology be confidently wrong?*
- *If a company trained a face-unlock system mostly on photos of one group of people, who would it work badly for? Whose job is it to notice?* (Bias comes from the data. This is the conversation CSTA 2-IC-21 is asking for.)
- *What would make Pip better: a smarter robot, or better photos?*

## Assessment

### Exit ticket

1. Choose one organelle you photographed. Describe what it looks like, what it does, and what you saw in the game that is evidence for what it does.
2. A cell's mitochondria stop working. Name two other parts of the cell that would be affected, and explain why.
3. Name one way the cell in the game is *not* like a real cell.

### Scoring guide for the student model (lesson 2)

| | Beginning | Developing | Proficient |
|---|---|---|---|
| **Parts** | Names a few parts. | Names most parts, with a function for some. | Names the parts and gives each a correct function. |
| **Parts working together** | Parts are shown separately. | Some parts are connected, without saying how. | Arrows show what passes between parts, and the model explains how the parts together keep the cell working. |
| **Using evidence** | No evidence given. | Evidence is given for one or two functions. | Functions are supported by observations (from the game, a microscope, or a text). |
| **Limits of a model** | Does not name a limit. | Names a limit of a model. | Names a limit and explains why it matters or why the model was made that way. |

### Field notes sheet

Copy this table, or have students rule it in their notebooks.

| Clue on the mission list | Its name | What it looks like (structure) | What it does (function) | What I saw it do |
|---|---|---|---|---|
| A giant purple ball | | | | |
| An orange bean | | | | |
| Blue sheets with dots | | | | |
| Turquoise tubes | | | | |
| Golden pancakes | | | | |
| A speckled green ball | | | | |
| Two pink barrels | | | | |
| A see-through bubble | | | | |

**Answer key**

| Clue | Name | The game's nickname | Function, as the game gives it | What reacts it |
|---|---|---|---|---|
| A giant purple ball | Nucleus | The control center | Holds the cell's DNA, the instructions for everything the cell makes and does | Sonar: sends out instructions |
| An orange bean | Mitochondrion | The power plant | Turns sugar and oxygen into energy the cell can use (ATP) | Sugar: burns it for energy |
| Blue sheets with dots | Rough ER | The protein factory | Folded sheets studded with ribosomes, where proteins are built | Sonar: builds proteins |
| Turquoise tubes | Smooth ER | The fat maker | Tubes with no ribosomes; makes fats (lipids) and helps break down poisons | Sonar: makes fats |
| Golden pancakes | Golgi apparatus | The post office | Finishes proteins, packs them into vesicles and ships them | Sonar: ships packages |
| A speckled green ball | Lysosome | The recycling crew | Bags of enzymes that break down worn-out parts and waste | Sugar: breaks it down |
| Two pink barrels | Centrioles | The cell-division helpers | Help organize the cell when it divides | Sonar: spin up |
| A see-through bubble | Vacuole | The storage bubble | Stores water, food or waste | Sugar: stores it |

Bonus finds, not on Pip's test: **ribosomes** (build proteins), a **motor protein** (carries cargo along the cell skeleton), and the **cell membrane** (decides what gets in and out).

## Where the game is not like a real cell

Use this list for the critique in lesson 2. Students will find some of these on their own.

- **Color.** Organelles are not orange, turquoise and gold. Under a light microscope most are nearly colourless, and the colors in textbook images are stains or artists' choices. The game uses color so that parts can be told apart at a glance.
- **Blocks.** Everything is built from little cubes. Real membranes are smooth and soft, and always moving.
- **Scale.** The sizes are squeezed together so that everything can be seen on one trip. A real ribosome is hundreds of times smaller across than a nucleus. Nothing the size of a submarine with people in it could pass through a channel protein, which lets through single ions.
- **Numbers.** The game's cell has a dozen or so mitochondria. A real animal cell can have hundreds or thousands.
- **Empty space.** The game's cytoplasm is open water with room to sail through. Real cytoplasm is packed with proteins, fibres and membranes.
- **Cut-away views.** The mitochondria are shown with a window cut in the side so the folds inside can be seen. Real ones are closed.
- **Speed.** Things happen in seconds so that students can see them. Some real events are far faster (ions crossing a membrane) and some slower (a mitochondrion takes a minute or more to divide).
- **Sugar.** Mitochondria do not take in whole sugar. Sugar is first split in the cytoplasm, and the mitochondria use the pieces. The game's version is the right idea at a middle school level: energy from food is released in the mitochondria.
- **Vacuoles.** Animal cells have small vacuoles that come and go. The single large vacuole in most diagrams belongs to plant cells.
- **Sonar** is a game tool. Cells do respond to signals from outside, and the calcium wave near the end of the trip is based on a real kind of signal, but not to sound from a submarine.
- **What is missing.** No chloroplasts or cell wall (it is an animal cell), and no cytoskeleton beyond the tracks the motor proteins walk on, no peroxisomes, and only a hint of the thousands of kinds of protein at work.

A good closing question: *“The designers knew all this. Why might they have made the model this way anyway?”*

## Extensions

- **Plant cell.** Have students design the plant cell version: what would be added (chloroplasts, a cell wall, a large central vacuole), what would Pip's new mission list say, and what would react to sunlight instead of sugar?
- **Real images.** Look at real micrographs of the same organelles and compare them with students' photos from the game. Which were easy to match? Which looked nothing alike?
- **Train a model on real pictures.** With [Teachable Machine](https://teachablemachine.withgoogle.com/), which Pip is modeled on, students can train a classifier on images of their own choosing and run the same three experiments.
- **Analogy writing.** The game calls the nucleus a control center and the Golgi a post office. Students write their own analogy for the whole cell (a school, a city, a kitchen) and say where the analogy breaks down.
- **Body systems.** A cell is a system made of parts. So is a body. Use the trip as the way into MS-LS1-3: cells form tissues, tissues form organs, and organs form systems.

## Common questions

**Can students save their photos or scores?** The best score on each computer is kept. Photos are not saved: they are gone when the game is closed. If you want a record, have students take a screenshot of the report card.

**What if a student finishes with no photos?** Pip says it cannot learn from nothing and offers another trip. That is a fair result, and a short lesson in itself.

**Does it need the internet?** No. Not to play, and not to train Pip.

**How long is a game?** About three minutes for the trip. The lab takes as long as a student spends naming photos, usually four to six minutes.

**Can a student get every answer right and still not understand cells?** Yes. Pip's test score measures the photos and labels, not the student's explanations. That is why the model and exit ticket in lesson 2 are the assessment, and the game is the experience they draw on.

---

Next Generation Science Standards is a registered trademark of WestEd. Neither WestEd nor the lead states and partners that developed the Next Generation Science Standards were involved in the production of this product, and do not endorse it. The CSTA K–12 Computer Science Standards are © Computer Science Teachers Association, quoted from the 2017 revision.
