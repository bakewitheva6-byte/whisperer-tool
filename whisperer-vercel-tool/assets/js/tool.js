(function () {
        "use strict";

        var FONTS = {
          upright: {
            css: '"Oswald", "Archivo Narrow", "Arial Narrow", "Liberation Sans Narrow", sans-serif',
            canvas: '"Oswald", "Archivo Narrow", "Arial Narrow", "Liberation Sans Narrow", sans-serif',
            weight: 600
          },
          tiktok: {
            css: '"Baloo 2", "Arial Rounded MT Bold", Arial, sans-serif',
            canvas: '"Baloo 2", "Arial Rounded MT Bold", Arial, sans-serif',
            weight: 800
          },
          arial: { css: "Arial, Helvetica, sans-serif", canvas: "Arial, Helvetica, sans-serif", weight: 700 },
          courier: { css: '"Courier New", Courier, monospace', canvas: '"Courier New", Courier, monospace', weight: 700 },
          impact: {
            css: 'Impact, Haettenschweiler, "Arial Narrow Bold", sans-serif',
            canvas: 'Impact, Haettenschweiler, "Arial Narrow Bold", sans-serif',
            weight: 400
          },
          times: { css: '"Times New Roman", Times, serif', canvas: '"Times New Roman", Times, serif', weight: 700 }
        };

        var textInput = document.getElementById("textInput");
        var dropzone = document.getElementById("dropzone");
        var fileInput = document.getElementById("fileInput");
        var changeBtn = document.getElementById("changeBtn");
        var preview = document.getElementById("preview");
        var previewImg = document.getElementById("previewImg");
        var overlay = document.getElementById("overlay");
        var overlayText = document.getElementById("overlayText");
        var overlayStroke = document.getElementById("overlayStroke");
        var overlayFill = document.getElementById("overlayFill");
        var fontSizeInput = document.getElementById("fontSize");
        var alignSelect = document.getElementById("alignSelect");
        var fontSelect = document.getElementById("fontSelect");
        var sizeSelect = document.getElementById("sizeSelect");
        var zoomRange = document.getElementById("zoomRange");
        var zoomValue = document.getElementById("zoomValue");
        var resetPosBtn = document.getElementById("resetPosBtn");
        var outlineCheck = document.getElementById("outlineCheck");
        var textColorInput = document.getElementById("textColor");
        var outlineColorInput = document.getElementById("outlineColor");
        var generateBtn = document.getElementById("generateBtn");
        var randomPhraseBtn = document.getElementById("randomPhraseBtn");
        var bgGrid = document.getElementById("bgGrid");
        var bgSearch = document.getElementById("bgSearch");
        var bgStatus = document.getElementById("bgStatus");
        var bgMore = document.getElementById("bgMore");
        var whisperMore = document.getElementById("whisperMore");
        var tabBackgrounds = document.getElementById("tabBackgrounds");
        var tabWhisper = document.getElementById("tabWhisper");
        var bgPanel = document.getElementById("bgPanel");
        var whisperPanel = document.getElementById("whisperPanel");
        var whisperSearch = document.getElementById("whisperSearch");
        var whisperStatus = document.getElementById("whisperStatus");
        var whisperGrid = document.getElementById("whisperGrid");
        var readyHint = document.getElementById("readyHint");
        var readyCollapse = document.getElementById("readyCollapse");
        var readyToggle = document.getElementById("readyToggle");
        var readyToggleBottom = document.getElementById("readyToggleBottom");
        var modalOverlay = document.getElementById("modalOverlay");
        var closeBtn = document.getElementById("closeBtn");
        var resultImg = document.getElementById("resultImg");
        var downloadBtn = document.getElementById("downloadBtn");
        var toast = document.getElementById("toast");

        var uploadedImg = null;      // HTMLImageElement with natural size
        var uploadedUrl = null;
        /* Image position inside the crop frame: focalX/focalY are the
           point of the image (0..1 of its natural size) placed at the
           frame centre, zoom multiplies the cover scale (1 = fill).
           One transform drives both preview and export canvas. */
        var focalX = 0.5;
        var focalY = 0.5;
        var imgZoom = 1;
        var generatedBlob = null;
        var generatedUrl = null;
        var selectedWhisperId = null;
        var selectedBgId = null;
        var toastTimer = null;
        var lastFocus = null;

        function showToast(msg, sticky) {
          toast.textContent = msg;
          toast.classList.add("show");
          if (toastTimer) clearTimeout(toastTimer);
          if (!sticky) {
            toastTimer = setTimeout(function () { toast.classList.remove("show"); }, 3600);
          }
        }
        function hideToast() {
          if (toastTimer) clearTimeout(toastTimer);
          toast.classList.remove("show");
        }

        function currentFontSizePx(previewWidth) {
          return previewWidth * 0.105 * parseFloat(fontSizeInput.value);
        }

        function updateGenerateState() {
          generateBtn.disabled = !(uploadedImg && textInput.value.trim().length > 0);
        }

        var OUTPUT_SIZES = {
          pinterest: [1000, 1500],
          story: [1080, 1920],
          square: [1080, 1080],
          post: [1080, 1350]
        };

        function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

        /* Cover-fit rect for a frameW x frameH box: image scaled to fill
           (x zoom), focal point at frame centre, clamped so no empty
           gaps ever show. Used identically by preview and export. */
        function imageTransform(frameW, frameH) {
          var natW = uploadedImg.naturalWidth;
          var natH = uploadedImg.naturalHeight;
          var scale = Math.max(frameW / natW, frameH / natH) * imgZoom;
          var dw = natW * scale;
          var dh = natH * scale;
          return {
            dw: dw, dh: dh,
            dx: clamp(frameW / 2 - focalX * dw, frameW - dw, 0),
            dy: clamp(frameH / 2 - focalY * dh, frameH - dh, 0)
          };
        }

        /* Focal range that keeps the frame covered in the preview box;
           clamping the state itself avoids a dead zone when dragging
           back from an edge. */
        function clampFocalToPreview() {
          if (!uploadedImg || !preview.clientWidth || !preview.clientHeight) return;
          var t = imageTransform(preview.clientWidth, preview.clientHeight);
          focalX = clamp(focalX, preview.clientWidth / (2 * t.dw), 1 - preview.clientWidth / (2 * t.dw));
          focalY = clamp(focalY, preview.clientHeight / (2 * t.dh), 1 - preview.clientHeight / (2 * t.dh));
        }

        function resetImagePosition() {
          imgZoom = 1;
          zoomRange.value = "1";
          focalX = 0.5;
          /* Portrait images: bias the crop to the top quarter so faces
             show by default instead of being cut off. */
          focalY = (uploadedImg && uploadedImg.naturalHeight > uploadedImg.naturalWidth) ? 0.25 : 0.5;
        }

        function updatePreview() {
          var size = OUTPUT_SIZES[sizeSelect.value];
          if (size) {
            preview.style.aspectRatio = size[0] + " / " + size[1];
          } else if (uploadedImg) {
            preview.style.aspectRatio = uploadedImg.naturalWidth + " / " + uploadedImg.naturalHeight;
          } else {
            preview.style.aspectRatio = "";
          }
          zoomValue.textContent = Math.round(imgZoom * 100) + "%";
          if (uploadedImg && preview.clientWidth && preview.clientHeight) {
            var t = imageTransform(preview.clientWidth, preview.clientHeight);
            previewImg.style.width = t.dw + "px";
            previewImg.style.height = t.dh + "px";
            previewImg.style.left = t.dx + "px";
            previewImg.style.top = t.dy + "px";
          }
          var w = preview.clientWidth || 420;
          var fs = currentFontSizePx(w);
          var font = FONTS[fontSelect.value] || FONTS.upright;

          overlayStroke.textContent = textInput.value;
          overlayFill.textContent = textInput.value;
          overlayText.style.fontFamily = font.css;
          overlayText.style.fontWeight = String(font.weight);
          overlayText.style.fontSize = fs + "px";
          overlayText.style.color = textColorInput.value;
          if (outlineCheck.checked) {
            overlayStroke.style.display = "";
            overlayStroke.style.webkitTextStroke = (fs * 0.14) + "px " + outlineColorInput.value;
          } else {
            overlayStroke.style.display = "none";
          }

          var align = alignSelect.value;
          var justify = "center", items = "center", textAlign = "center";
          if (align === "top") { items = "flex-start"; }
          else if (align === "bottom") { items = "flex-end"; }
          else if (align === "left") { justify = "flex-start"; textAlign = "left"; }
          else if (align === "right") { justify = "flex-end"; textAlign = "right"; }
          else if (align === "top-left") { justify = "flex-start"; items = "flex-start"; textAlign = "left"; }
          else if (align === "top-right") { justify = "flex-end"; items = "flex-start"; textAlign = "right"; }
          else if (align === "bottom-left") { justify = "flex-start"; items = "flex-end"; textAlign = "left"; }
          else if (align === "bottom-right") { justify = "flex-end"; items = "flex-end"; textAlign = "right"; }
          overlay.style.justifyContent = justify;
          overlay.style.alignItems = items;
          overlayText.style.textAlign = textAlign;

          updateGenerateState();
        }

        /* ---------- image loading ---------- */
        function setUploadedImage(img, url) {
          if (uploadedUrl) URL.revokeObjectURL(uploadedUrl);
          uploadedUrl = url;
          uploadedImg = img;
          previewImg.src = url;
          document.body.classList.add("has-image");
          resetImagePosition();
          updatePreview();
        }

        function clearBgSelection() {
          bgGrid.querySelectorAll(".bg-thumb.selected").forEach(function (b) {
            b.classList.remove("selected");
            b.setAttribute("aria-pressed", "false");
          });
          whisperGrid.querySelectorAll(".whisper-thumb.selected").forEach(function (b) {
            b.classList.remove("selected");
            b.setAttribute("aria-pressed", "false");
          });
          selectedWhisperId = null;
          selectedBgId = null;
        }

        function loadFile(file) {
          if (!file) return;
          if (!/^image\//.test(file.type)) {
            showToast("That file is not an image — pick an image file.");
            return;
          }
          var url = URL.createObjectURL(file);
          var img = new Image();
          img.onload = function () {
            clearBgSelection();
            setUploadedImage(img, url);
          };
          img.onerror = function () {
            URL.revokeObjectURL(url);
            showToast("Could not load that image — try another one.");
          };
          img.src = url;
        }

        dropzone.addEventListener("click", function () { fileInput.click(); });
        changeBtn.addEventListener("click", function () { fileInput.click(); });
        fileInput.addEventListener("change", function () {
          if (fileInput.files && fileInput.files[0]) loadFile(fileInput.files[0]);
          fileInput.value = "";
        });

        ["dragenter", "dragover"].forEach(function (ev) {
          document.addEventListener(ev, function (e) {
            e.preventDefault();
            dropzone.classList.add("dragging");
          });
        });
        ["dragleave", "drop"].forEach(function (ev) {
          document.addEventListener(ev, function (e) {
            e.preventDefault();
            if (ev === "drop" || e.target === document.documentElement) {
              dropzone.classList.remove("dragging");
            }
          });
        });
        document.addEventListener("drop", function (e) {
          var files = e.dataTransfer && e.dataTransfer.files;
          if (files && files[0]) loadFile(files[0]);
        });

        /* ---------- ready phrases ----------
           1,050 famous whisper-style phrases, 210 per category (Funny,
           Relatable, Sad, Love, School): short lowercase confessions
           everyone relates to. Each
           category (and "all") draws from a shuffled queue, so no
           phrase repeats until its whole pool has been used. */
        var PHRASES = {
          funny: [
            "my bed and i are in a committed relationship", "coffee first, questions later",
            "my brain has too many tabs open", "running late is my cardio",
            "adulting is mostly googling things and hoping", "my wallet cries every time i open it",
            "i whisper because my thoughts are too loud", "i followed my heart and it led me to the fridge",
            "procrastinators unite, tomorrow", "sleep schedule? basically a rumor",
            "exercise? i thought you said extra fries", "sarcasm is my second language",
            "the couch misses me when i leave", "fluent in movie quotes and random facts",
            "nap time should be an olympic sport", "phone battery outlasts my motivation",
            "housework cannot kill me, but why risk it", "gravity and i have a complicated relationship",
            "plants hear all my secrets", "common sense is surprisingly uncommon",
            "putting the pro in procrastinate", "breakfast for dinner is elite behavior",
            "my dog thinks i am amazing, case closed", "wifi went down, so i talked to my family, they seem nice",
            "router gets my best compliments when the wifi works", "diet starts monday, every monday",
            "patience is buffering, please wait", "adulthood is paying bills and being tired",
            "came, saw, forgot why i came", "stomach growls louder than my alarm",
            "monday should come with a warning label", "pillow gives me a new hairstyle every night",
            "blankets understand me better than people", "bank account and i need couples therapy",
            "laughing at my own jokes before the punchline", "cleaning my room means moving piles around",
            "mirror and i disagree every morning", "short? no, the shelf is just rude",
            "talking to myself is how i get expert advice", "fridge light is my midnight spotlight",
            "vacation from my vacation, please", "shyness disappears when the food arrives",
            "brain at 3am starts its own podcast", "tripping counts as a random gravity check",
            "laundry day is just a fashion crisis", "alarm clock is my least favorite song",
            "opening snacks quietly is an olympic event", "pizza is a vegetable if you believe hard enough",
            "life needs a laugh track", "silently correcting your grammar",
            "weekends go by at double speed", "to-do list is judging me from the desk",
            "running on caffeine and questionable decisions", "broke, but building character apparently",
            "shadow has more energy than me", "opened the fridge for inspiration, not food",
            "dancing in the kitchen counts as cardio", "thoughts need a mute button",
            "reason we cannot have nice schedules? me", "boredom made me rearrange my whole room",
            "cat pays no rent and still runs the house", "yelling takes energy i am saving for later",
            "leftovers taste like a second chance", "shoes squeak exactly when i try to be sneaky",
            "bought a planner to plan my procrastination", "morning people scare me a little",
            "hair has its own weather system", "tripped over absolutely nothing, gracefully",
            "floor and i meet often", "jokes need a warning and a drumroll",
            "saving money by staying home and ordering takeout", "cooking shows make me feel like a chef with cereal",
            "umbrella flips exactly when i need it most", "mirror compliments are part of my morning routine",
            "early arrivals make me suspicious", "socks disappear into another dimension",
            "six more hours of sleep sounds perfect", "traffic turns me into a philosopher",
            "wallet said no, stomach said yes", "fluent in awkward silence",
            "hiccups always arrive during serious moments", "chair squeaks like it has opinions",
            "waving at security cameras just in case", "forgetting why i walked in is my superpower",
            "closet is full and i have nothing to wear", "wifi password shared like a family secret",
            "naps fix problems that logic cannot", "monday loading screen lasts all day",
            "arguing with the gps and losing", "dessert goes to a separate stomach, obviously",
            "reflection needs better lighting", "clumsy? furniture attacks me first",
            "secrets sound better at low volume", "hunger has its own soundtrack",
            "hoodies are my mood, mostly", "hungry detective mode: activated for snacks",
            "diary knows less than my search history", "small wins deserve a happy dance",
            "snooze button is my best friend", "thoughts wander off without permission",
            "houseplants receive daily pep talks", "rice should not be this dramatic to cook",
            "laugh is louder than my voice", "nap needed after doing absolutely nothing",
            "stairs count as betrayal after leg day", "money disappears near snack aisles",
            "elevator music is my theme song now", "quiet does not mean agreement, it means hungry",
            "bedtime story is scrolling until the phone drops", "silent judging from my cat keeps me humble",
            "sales make my money nervous", "glasses needed to find my glasses",
            "libraries make my stomach growl louder", "dog has a better social life than me",
            "reading the menu for an hour is my hobby", "cereal counts as dinner when cooking for one",
            "alarm and i negotiate every morning", "laughing at the wrong moment is my talent",
            "midnight kitchen hums its own song", "hair tie collection vanished again",
            "automatic doors get a thank you from me", "pre-coffee version of me is not friendly",
            "steps double when food is ready", "snacks in every bag, just in case",
            "couch has a dent shaped like me", "chaos arrives right at bedtime",
            "professionally late by five minutes", "whispering makes my secrets sound important",
            "silent judging is a household sport", "hobbies that are not snacking, currently searching",
            "moon is my night light", "mismatched socks, fully accepted now",
            "talking to the tv like it can hear me", "broke plus hungry equals dangerous decisions",
            "motivation arrives after the deadline", "dreams stay secret until they come true",
            "shower is where i win every argument", "phone falls on my face at night, classic",
            "not ignoring you, just recharging", "leftovers at 2am hit different",
            "bed is my favorite travel destination", "snack before deciding on a snack",
            "grocery lists sound dramatic read aloud", "snooze button lives in my head too",
            "best thinking happens in the shower", "adulthood means buying your own cake",
            "plants are thriving out of spite", "giggles arrive at the worst moments",
            "wifi password is the real house key", "hunger decides my mood",
            "car starts better after a pep talk", "naps are time travel to dinner",
            "closet door hides a clothing avalanche", "reason the group chat is muted? probably me",
            "cooking pasta makes me feel like a chef", "dreams need subtitles",
            "snack drawer exists for emergencies", "morning silence is self defense",
            "shadow follows me like a fan", "birthday candles hear all my wishes",
            "elevator silence is my stage fright", "shoes tell stories my mouth will not",
            "coffee needed to make coffee", "boredom turns me into a room decorator",
            "names vanish, song lyrics stay forever", "mornings and small talk both exhaust me",
            "pillow hears the unfiltered version", "fridge is emptier than my diet promises",
            "dancing like nobody is watching, then checking", "hunger makes every decision dramatic",
            "money and i are taking a break", "goodnight phone, then one more scroll",
            "moon gets my best overthinking", "cat sleeps in my spot on purpose",
            "holiday from my own thoughts, please", "snacks taste better when they are not mine",
            "laugh echoes in quiet rooms", "main character until chores appear",
            "sneaky voice activated for no reason", "bed wins every argument",
            "forgetting i am an adult now, again", "grocery store turns me into a chef with no plan",
            "motivation is on airplane mode", "stars get my late night updates",
            "tired and wired at the same time", "hair looks best when nobody will see it",
            "nap, snack, and a miracle, in that order", "sundays belong to me and the couch",
            "small talk makes me buffer", "memes instead of sleep, again",
            "ordering quietly still gets my name wrong", "dog steals my blanket and my heart",
            "dramatic? no, the situation is", "leftovers disappear when siblings are near",
            "charger is always in another room", "voice is still asleep before coffee",
            "early bedtime is my wildest plan", "dinner arrival deserves applause",
            "silence and zero notifications, please", "tomorrow me can handle it, probably",
            "dentist asks questions while my mouth is full", "parking far away counts as a hike",
            "weather app lies with confidence", "keys hide exactly when i am late",
            "birthday candles now need a fire permit", "group photos always catch me blinking",
            "charging cable only works at one angle", "cooking eggs should not feel like a boss fight",
            "small talk about weather deserves a trophy", "autocorrect changes my words into chaos"
          ],
          relatable: [
            "nobody texts first anymore", "we all pretend we read the terms and conditions",
            "that 3am overthinking hits different", "rehearsing a phone call before making it",
            "sometimes disappearing for a bit sounds perfect", "everyone is winging it more than they admit",
            "camera roll full of screenshots i will never look at", "saying you too when the waiter says enjoy your meal",
            "growing up means nobody really has it figured out", "homework used to be the biggest problem",
            "scrolling for hours and remembering nothing", "fridge opened again, hoping new food appeared",
            "chair in my room is just a clothes mountain", "waving back at someone who was not waving at me",
            "five alarms set, negotiating with every one", "we should hang out, said forever, planned never",
            "social battery dies halfway through the day", "phone checked just to avoid small talk",
            "wrong lyrics sung with full confidence", "time checked and forgotten instantly",
            "one song can fix the whole mood", "shower arguments won hours later",
            "planner bought, everything still forgotten", "embarrassing moment from years ago, replayed nightly",
            "on my way, said from my bed", "drawer full of mystery cables for lost devices",
            "panic when the phone is not in my pocket", "replies sent in my head only",
            "pretending the movie ending made sense", "mood depends on sleep, weather, and snacks",
            "cancelled plans bring instant relief", "talking to myself while cooking",
            "that one friend is always ten minutes late", "saving money by simply not going out",
            "favorite spoon defended like family", "nodding along while hearing absolutely nothing",
            "everyone is tired, just in different ways", "books bought faster than they are read",
            "locked door checked one more time", "thoughts get louder when the lights go off",
            "laughing before finishing my own joke", "playlist for every mood except productive",
            "names forgotten five seconds after hearing them", "elevator button pressed like it helps",
            "energy arrives at midnight for no reason", "one more episode becomes five",
            "comfort show rewatched for the hundredth time", "relief when someone else cancels first",
            "rehearsed words replaced by random ones", "empty boxes kept just in case",
            "younger than my age, forever in my head", "whole day planned around meals",
            "break needed from people, not from life", "long message typed, then deleted",
            "hungry but too tired to cook", "song remembered, reason for walking in forgotten",
            "same video watched three times while zoning out", "fine, said while clearly overthinking",
            "47 tabs open and using none of them", "phone charged before i charge myself",
            "introverts recharge by cancelling and staying home", "text sent three hours ago, still overthinking it",
            "early arrival means waiting in the car", "reply forgotten, guilt for days",
            "wanting company and solitude at the same time", "message reread to check the tone",
            "meme laughed at, sent to nobody", "favorite corner of the couch is sacred",
            "weekend sleep repays the whole week", "weather checked like it decides my personality",
            "saying sorry when someone bumps into me", "door held, awkward little jog received",
            "pretending to know where we are going", "song on repeat until it loses meaning",
            "new life wanted, nap needed first", "productive at 1am, useless at noon",
            "recipes saved and never cooked", "rich for one hour after payday",
            "starting monday, again, apparently", "music needed for the simplest task",
            "overexplaining to avoid being misunderstood", "embarrassing thing remembered, good thing forgotten",
            "friend everyone vents to, that is me", "hoping for an invite, dreading the actual going",
            "read receipts checked again", "mirror conversations are real conversations",
            "happy birthday sung to me, awkwardness unlocked", "hands in photos, nowhere to put them",
            "it is okay, said when it is not", "alone time needed after a perfectly good day",
            "adult life is mostly deciding what to eat", "eight hours of sleep and still tired",
            "big dreams, very small energy budget", "travel everywhere, wallet says otherwise",
            "phone on silent, everything missed", "resting comes with guilt attached",
            "five more minutes lasts an hour", "quiet until comfortable, then unstoppable",
            "childhood summers felt endless", "friendships drift without a single fight",
            "friends in different time zones now", "behind in life while everyone posts highlights",
            "behind-the-scenes compared to their best moments", "a simple life in a loud world, please",
            "small progress nobody saw still counts", "rest is not laziness, learning that slowly",
            "saying no without writing an essay about it", "places outgrown that once felt like home",
            "old chats kept for memories", "easy friendships are missed most",
            "busy and bored at the same time", "wanting change but fearing the first step",
            "head full of ideas, no starting point", "one video watched, motivation unlocked",
            "room cleaned to avoid real problems", "everything reorganized instead of starting",
            "remember that, said, forgotten instantly", "lists written to feel in control",
            "finished task added just to cross it off", "hungry, tired, and emotional all at once",
            "hug needed, asking feels hard", "alarm treated as a suggestion",
            "notifications checked before eyes fully open", "phone in hand, asleep anyway",
            "work dreamed about, tired on waking", "song stuck in my head all day",
            "dream remembered for exactly ten seconds", "simple phone call, full nervous system activated",
            "order practiced before the cashier asks", "wrong name said, hoping nobody noticed",
            "tripped in public, pretended it was intentional", "laughing at the wrong moment and making it worse",
            "joke understood last, as usual", "blinking in every group photo",
            "favorite mug makes tea taste better", "best bite saved for last",
            "fries eaten in the car before home", "not hungry, then half of yours eaten",
            "same order every single time", "menu read even after deciding",
            "dessert wanted, pretending to think about it", "sharing food is a love language, sometimes",
            "cooking at home to save money, ordering anyway", "grocery shopping hungry is a financial mistake",
            "guest snacks eaten before guests arrive", "secret snack stash, location classified",
            "midnight snacks taste better for no reason", "full stomach, sweet tooth still active",
            "just one bite, whole thing finished", "food improves a bad day a little",
            "group chat silent until someone needs something", "left on read by the whole group",
            "voice note sent, regret immediate", "own voice note replayed to check the sound",
            "typed, deleted, typed, deleted, sent ok", "emoji choice overthought for five minutes",
            "meme sent instead of saying i miss you", "story viewers checked twice",
            "photo posted, deleted an hour later", "drafts kept that nobody will ever see",
            "3,000 photos, none i like of myself", "40 selfies taken, none chosen",
            "cute until the front camera opens", "filter used, real face forgotten",
            "outfit ideas saved for a life i do not live", "clothes bought for a future version of me",
            "same hoodie worn all week", "dressed up with nowhere to go",
            "confident at home, shy outside", "natural smile practiced in the mirror",
            "voice in videos sounds like a stranger", "photogenic only when no camera is around",
            "tired look despite trying my best", "comparing myself to strangers on the internet",
            "scrolling suddenly makes life feel behind", "app closed and reopened instantly",
            "early sleep planned, scrolling till 2am", "nothing done yesterday, tired today anyway",
            "weekend needed to recover from the weekend", "sunday evening already feels like monday",
            "monday arrives faster than friday ever does", "friday mood starts thursday night",
            "waiting all week for two days of freedom", "holidays end before they even start",
            "time moves faster every year", "childhood felt slow, adulthood feels rushed",
            "summer used to last forever", "days with no notifications are missed",
            "outside until the streetlights came on", "calling a friend's house to ask if they could play",
            "renting a movie was a whole event", "burned cd meant everything back then",
            "notes passed secretly in class", "crush told to everyone except them",
            "pretending not to care while caring a lot", "mirror checked before seeing that one person",
            "smiling at a text like an idiot", "sweet message reread on a bad day",
            "screenshot kept that makes me happy", "shy around the person i like most",
            "wanting to text first but waiting", "pretending i was not waiting for that reply",
            "their name pops up, heart races", "nervous and excited at the same time",
            "goodbye said, one more thing remembered", "hug held a second longer than usual",
            "people missed that i saw yesterday", "wishing i could pause a good moment",
            "laughing so hard it hurts in the best way", "little moments are remembered most"
          ],
          sad: [
            "some people leave without saying goodbye", "smiling so nobody asks questions",
            "pretending to be okay is exhausting", "memories can hurt more than people",
            "missing the person i used to be", "silence sometimes says everything",
            "thoughts get louder after midnight", "surrounded by people, still feeling alone",
            "healing is not a straight line", "giving everything to someone who gave nothing",
            "bad days are allowed to be bad", "rain understands quiet moods",
            "conversations i will never have again still echo", "wounds exist that never show outside",
            "waiting for a text that will not come", "apologies rarely come from people who hurt us",
            "learning to be alone the hard way", "crying in the shower so nobody hears",
            "words fail when the heart is full", "not every smile means happiness",
            "carrying pain i never talk about", "goodbyes do not always need words",
            "time wished rewound just once", "emptiness sounds loudest after they leave",
            "trusting less and noticing more", "some days, surviving is enough",
            "old photos, old me, old ache", "tears say what the mouth cannot",
            "pretending it does not hurt anymore", "loneliness is a quiet kind of ache",
            "chances given until none were left", "memories follow me into every room",
            "being strong all the time is tiring", "heart remembers what the mind tries to bury",
            "smiling in photos, crying in private", "invisible scars still ache",
            "missing being someone's first choice", "love alone does not fix everything",
            "losing myself while trying to keep everyone", "silence after an argument says plenty",
            "one day it might hurt less", "lessons disguised as people, not lifetimes",
            "feelings hidden where nobody can reach them", "forgetting is hard when memories were beautiful",
            "healing takes longer than anyone admits", "night knows every secret i keep",
            "a version of us that never existed still hurts", "pain changes people quietly",
            "not everyone stays, and that still stings", "tired heart stops hoping out loud",
            "sadness hidden behind jokes", "someone to stay, just once, please",
            "hardest goodbyes are the unsaid ones", "online status checked again",
            "broken trust never sounds the same", "home used to be a person",
            "numb days happen from start to finish", "wishing they knew how much it hurt",
            "letting go while still caring is brutal", "pain might make sense someday, not today",
            "childhood home feels far away now", "friends drift apart without a single fight",
            "growing up means losing people slowly", "laughter that used to fill the house is gone",
            "empty chairs tell their own stories", "birthdays feel different without certain people",
            "songs bring back people i cannot call", "places hold memories i cannot revisit",
            "old messages hurt to read and hurt to delete", "number kept that i will never dial again",
            "hearing their name still stops me", "dreams bring back people i lost",
            "waking up and remembering they are gone", "grief arrives in ordinary moments",
            "familiar smell can break a whole day", "advice missed from someone no longer here",
            "wishing for one more ordinary day together", "love remains after people leave",
            "saying i am fine because explaining takes energy", "quiet ones struggling go unnoticed",
            "strong friend gets lonely too", "everyone vents to me, nobody asks about me",
            "holding everyone together while falling apart", "invisible in a crowded room",
            "wanting to be understood without explaining", "option instead of priority, tired of it",
            "always there for others, rarely chosen back", "love given that i never received",
            "replaceable is a special kind of hurt", "forgotten by people i remembered daily",
            "trust broke, and so did something in me", "promises sound different after they are broken",
            "loyalty meant more to me than to them", "betrayal usually comes from someone close",
            "real ones revealed the painful way", "fake friends smile the widest",
            "being used leaves a quiet shame", "kindness should not cost self respect",
            "saying yes while my heart said no", "peace kept at the cost of myself",
            "apologizing just to end the silence", "blaming myself for things i did not cause",
            "every word said, overthought later", "conversations replayed at 3am",
            "anxiety makes small things feel huge", "racing mind never really rests",
            "behind in life hurts quietly", "comparing pain helps nobody",
            "everyone ahead while i stand still", "dreams feel far when energy is low",
            "motivation disappears on the hardest days", "getting out of bed can be the victory",
            "showering and eating count as progress some days", "small steps still count, even shaky ones",
            "rest is not failure", "asking for help is harder than it looks",
            "support needed, asking feels impossible", "tired in a way sleep cannot fix",
            "burnout makes everything feel gray", "joy feels distant, not gone forever",
            "who i was before everything changed feels far away", "innocence left quietly, without a goodbye",
            "forever people taken by growing up", "school friends became strangers with memories",
            "family dinners are not what they used to be", "moving away means missing everything slowly",
            "distance changes even strong bonds", "calls got shorter, then stopped",
            "old photos checked at 2am again", "nostalgia hurts in a soft way",
            "wishing i had taken more photos together", "voices remembered that i will never hear again",
            "gift kept from someone who left", "hoodie kept that still holds memories",
            "song on shuffle ruined my whole mood", "anniversaries of loss sneak up quietly",
            "holidays highlight who is missing", "empty side of the heart aches most",
            "love letters turned into lessons", "crushes hurt most when they never knew",
            "watching them choose someone else", "almost, never the choice",
            "feelings stayed long after they left", "unrequited love teaches silent patience",
            "hoping they would notice, they never did", "smiling while my heart broke quietly",
            "pretending to be happy for them", "letting them go was love too",
            "missing them and knowing i should not text", "healing means not checking anymore",
            "staring at the ceiling on sleepless nights", "moonlight makes lonely rooms feel bigger",
            "quiet houses hold loud thoughts", "insomnia and overthinking are close friends",
            "tears fall easiest when nobody is watching", "pillows know every secret",
            "crying silently is a skill i never wanted", "morning comes and i pretend again",
            "makeup hides tired eyes, not tired hearts", "filters cannot fix a heavy heart",
            "happy photos posted on sad days", "laughing in public, silent at home",
            "fine is my most practiced lie", "nobody asks twice, so honesty stops",
            "hug wanted without having to beg", "comfort craved from someone who left",
            "homesick for a place that no longer exists", "safety missed more than anything",
            "childhood felt safer than adulthood", "responsibility arrived before i was ready",
            "bills, stress, and missing simpler days", "working hard and still feeling stuck",
            "dreams postponed again and again", "others succeeding while i struggle",
            "jealousy mixed with shame for feeling it", "proud and sad at the same time",
            "success feels empty without someone to share it", "loneliness at the top is still loneliness",
            "nobody claps for quiet survival", "surviving quietly still deserves respect",
            "ache will be a memory one day", "healing is slow, but it is happening",
            "broken hearts still learn to beat again", "scars prove i survived it",
            "softer days are coming, i hope", "light returns in small moments first",
            "breathing feels easier some mornings now", "laughing again without guilt",
            "remembering them kindly, missing them less", "letting go does not erase love",
            "closure sometimes comes from within", "forgiving does not mean forgetting",
            "peace is worth more than answers", "choosing myself finally feels right",
            "boundaries hurt before they heal", "walking away saved what was left of me",
            "starting over is scary and necessary", "new chapters need old pages closed",
            "hope whispers even on dark days", "storms pass, even long ones",
            "pain taught me what i deserve", "loneliness taught me my own company",
            "silence taught me to listen to myself", "loss taught me to love louder",
            "grief is love looking for a home", "missing someone is proof they mattered",
            "hearts heal in their own time", "tomorrow might feel lighter",
            "hope held with tired hands", "still here, still trying, still healing"
          ],
          love: [
            "your name still makes my phone feel exciting", "home is wherever your laugh is",
            "falling a little more every ordinary day", "hand in hand with you feels perfect",
            "choosing you again, every single day", "ordinary moments feel magical beside you",
            "finding you in every lifetime sounds right", "your smile is my favorite view",
            "forever feels short when i imagine it with you", "calm arrived the day you did",
            "love songs finally make sense", "fate stopped sounding silly after you",
            "your voice is my favorite sound", "more than yesterday, less than tomorrow, always you",
            "good mornings make sense with you", "heart jumps when your name appears",
            "warm hugs from you fix cold days", "all my tomorrows look better with you",
            "hardest goodbye, favorite hello, same person", "feelings arrived before i noticed them",
            "heart feels at home near you", "every universe, i would look for you",
            "your laugh could be my favorite song", "waking up beside you is the dream",
            "next to you is my favorite place", "maybe turned into forever with you",
            "the way you look at me melts me", "today, tomorrow, always, you",
            "moments with you feel like movie scenes", "adventure sounds better holding your hand",
            "falling asleep thinking about your smile", "forever sounds easy when you say it",
            "heart knew before my head caught up", "missing piece found, finally",
            "i love you in languages i cannot speak", "hugs from you repair what words cannot",
            "favorite distraction, favorite person", "growing old and silly together sounds perfect",
            "ordinary days glow a little with you", "souls recognize each other quietly",
            "light finds me through your kindness", "effortless and endless, that is how this feels",
            "peace lives in your presence", "favorite chapter of my life is you",
            "oceans feel small if you are smiling", "with the right person, love feels simple",
            "heartbeat gets louder near you", "cheeks hurt from smiling around you",
            "coffee is great, you are better", "answered prayers can look like a person",
            "forever is only the beginning", "holding your hand still gives me butterflies",
            "safe place in a loud world, that is you", "every version of you deserves love",
            "understood without explaining, finally", "watching you laugh is pure happiness",
            "our story deserves a lifetime of pages", "waiting a thousand lifetimes would still be worth it",
            "life turned into a love story with you", "loving you is my favorite habit",
            "he has no idea how often i think about him", "crushes make ordinary days exciting",
            "smiling at my phone because of one text", "rereading your message like a love letter",
            "butterflies every time our eyes meet", "pretending not to look, looking anyway",
            "heart racing when you walk in", "shy around you, loud with everyone else",
            "hoping you notice the new hairstyle", "saving your photo like a treasure",
            "dreaming about a first date with you", "nervous laughter gives me away",
            "text first wanted, overthinking instead", "waiting for your reply feels like forever",
            "name in my notifications, instant smile", "liking you quietly from across the room",
            "friends tease me because it is obvious", "blushing when someone mentions your name",
            "imagining us in every love song", "one compliment from you lasts all week",
            "fate keeps putting us together, hopefully", "accidental eye contact, instant butterflies",
            "wishing you knew how special you are", "feelings kept secret for now",
            "name written in my notebook margins", "daydreaming because of you, again",
            "smiling for no reason, reason is you", "wanting to be the reason you smile",
            "jealous of people who see you daily", "crush feelings are sweet and terrifying",
            "long distance, same heartbeat", "miles apart, still my favorite person",
            "video calls are our little dates", "counting days until i hug you again",
            "time zones cannot dim this feeling", "missing you is my daily routine",
            "photos of my ordinary day sent to you", "falling asleep on call with you",
            "voice through the phone still calms me", "distance tests love, ours is passing",
            "airports will witness our happiest hug", "across cities and screens, still yours",
            "patience is love in long distance form", "every goodbye makes the next hello sweeter",
            "keeping your hoodie until you return", "scent of your hoodie when i miss you",
            "letters written that i will give you someday", "dreaming of the day distance ends",
            "home is a person, and mine is far away", "soon is my favorite word with you",
            "love is sharing fries without complaining", "stealing your hoodie is my love language",
            "laughing at jokes only we understand", "dancing in the kitchen at midnight with you",
            "cooking together and making a mess", "grocery shopping feels like a date with you",
            "holding hands in the car, always", "falling asleep during movies on your shoulder",
            "singing badly together on road trips", "inside jokes are our secret language",
            "ugly selfies only you get to see", "memes are how we say i miss you",
            "coffee order remembered, that is love", "listening to my stories like they matter",
            "cheering for me louder than anyone", "believing in me before i believe in myself",
            "tears wiped, laughter after, always you", "staying during hard days, not just good ones",
            "patience chosen when i am difficult", "apologizing first because peace matters more",
            "wedding bells sound sweet in my imagination", "house imagined full of our laughter",
            "growing gray together sounds beautiful", "holding hands at eighty, still flirting",
            "building a life, one small dream at a time", "forever home, forever person, forever us",
            "promises feel safe when you make them", "ring or no ring, my heart is yours",
            "yes to a lifetime with you", "love that lasts is love that listens",
            "partnership means facing storms together", "dreams built side by side",
            "family starts with two hearts choosing each other", "future kids will hear our story someday",
            "home cooked meals and your laughter, perfect future", "sunday mornings with you for life",
            "traveling the world holding your hand", "growing, changing, and still choosing us",
            "love matures, butterflies stay", "old love songs will be about us someday",
            "soft love is my favorite kind", "gentle words from you heal me",
            "being loved loudly feels amazing", "quiet love can be the deepest",
            "affection in small gestures melts me", "forehead kisses fix almost everything",
            "held like i am precious", "looked at like i am art",
            "compliments from you stay in my head", "feeling beautiful through your eyes",
            "safe love never makes me guess", "consistency is romantic",
            "effort is attractive, always", "remembering small details is love",
            "making time for me speaks volumes", "protecting my heart like your own",
            "respecting my feelings is everything", "loyalty looks good on you",
            "honesty makes love feel safe", "trust with you feels natural",
            "moonlight walks and your hand in mine", "stars look brighter beside you",
            "sunset dates should last forever", "rain sounds romantic when we are together",
            "umbrella shared, getting wet anyway", "picnic dates and your terrible jokes",
            "bookshop dates and holding hands between shelves", "coffee dates that turn into hours",
            "walking slowly so the date lasts longer", "goodbye at the door, texting immediately after",
            "first kiss butterflies never really leave", "nervous hands, happy hearts",
            "leaning on your shoulder feels like peace", "your heartbeat is my favorite lullaby",
            "cuddles solve most bad days", "warm blankets, your arms, perfect evening",
            "movie nights are better tangled up with you", "laughing until we cannot breathe together",
            "silence with you never feels awkward", "talking until 3am and still not tired of you",
            "loving you taught me softness", "healing feels easier with your support",
            "loved at my worst, thank you for staying", "patience from you rebuilt my trust",
            "being chosen every day feels healing", "calm, not confusing, that is how love should feel",
            "healthy love is my favorite plot twist", "commitment feels exciting with you",
            "gratitude looks like holding you tighter", "fate thanked for your timing",
            "meeting you changed everything quietly", "songs remind me of you everywhere",
            "places feel special because we were there", "memories with you are my treasures",
            "photographing us to freeze happiness", "ticket stubs kept from our dates",
            "anniversary dates still give me butterflies", "easiest decision i ever made was you",
            "heart full, hands held, soul calm", "us, always us, in every chapter"
          ],
          school: [
            "bell does not dismiss us, apparently the teacher does", "group projects mean one person does everything",
            "studied everything except what was on the test", "monday mornings should be illegal",
            "backpack heavier than my motivation", "teacher said it would not be on the test, it was",
            "sleep is my favorite subject", "youtube taught me more than the textbook",
            "borrowing a pen and keeping it forever", "exam week turns everyone philosophical",
            "understood the lesson until homework started", "waking up tired is a school skill",
            "cafeteria line is a survival game", "attendance brought me here, not curiosity",
            "notes are mostly doodles with confidence", "no stupid questions, until someone asks one",
            "memorizing for the test, forgetting right after", "clear your desks, instant panic",
            "class group chat is memes and homework panic", "best work happens the night before it is due",
            "library corners are perfect hiding places", "every class has one very loud person",
            "counting minutes until lunch", "homework is school following me home",
            "substitute teacher day feels like a holiday", "pretending to take notes while drawing",
            "exam stress creates 2am poets", "reminding the teacher about homework should be illegal",
            "sleeping with eyes open is a learned skill", "bell ringing is the sweetest sound",
            "guessing half the answers with confidence", "presentations make hearts race",
            "hallway between classes is traffic", "snacks in my bag are survival supplies",
            "teachers somehow see everything", "one subject ruins the whole average",
            "essays written the morning they are due", "snooze button versus school bus, daily battle",
            "class clown saves boring lessons", "locker combination forgotten weekly",
            "group work, i work, they watch", "cancelled class feels like winning",
            "highlighting everything, learning nothing", "principal walks by, everyone becomes silent",
            "friends from school become family", "outfit planned, hoodie worn anyway",
            "math letters pretending to be numbers", "one teacher makes everything interesting",
            "energy saved for after school", "test was easy, said nobody ever",
            "trips with school create the best memories", "nodding in class like everything makes sense",
            "answering wrong loudly, unforgettable", "last day of school feels like freedom",
            "studying with music, singing instead", "teachers deserve medals for patience",
            "hard days, golden memories, that is school", "one day we will miss this chaos",
            "alarm clock wins every school morning", "weekend disappears too fast",
            "first period should start at noon", "waking up in darkness for school feels wrong",
            "breakfast skipped, stomach growling in class", "bus rides are half sleep, half gossip",
            "running for the bus is morning cardio", "homework forgotten on the kitchen table",
            "dog ate my homework is still not believable", "assignments printed at the last minute",
            "charger forgotten, phone dying by lunch", "uniform itches, shoes squeak, day begins",
            "hair done, rain ruins it before first bell", "late slip collection growing",
            "hallway crush sightings make mornings better", "best friend saved me a seat, hero",
            "desk doodles tell semester stories", "passing notes still beats texting in class",
            "whispering in class and getting caught anyway", "teacher calls my name, brain goes blank",
            "knowing the answer, too shy to raise my hand", "hand raised, teacher picks someone else",
            "pop quiz, heart attack in paper form", "multiple choice, all options look correct",
            "essay questions need three pages from two facts", "word count padding is an art form",
            "bibliography takes longer than the essay", "citations formatted at midnight",
            "group presentation, one person reads everything", "slides made the night before, obviously",
            "projector fails, class cheers silently", "wifi down, lesson becomes storytelling",
            "science experiments smell like regret", "lab partner does everything, i take notes",
            "dissecting things was not in my plans", "history dates refuse to stay memorized",
            "geography maps all look the same under pressure", "english essays about books i skimmed",
            "summary read instead of the novel, guilty", "poetry analysis, curtain was probably just blue",
            "math word problems need detective skills", "calculator forgotten on test day, nightmare",
            "art class is therapy with paint", "music class, everyone suddenly shy to sing",
            "gym class humbles everybody equally", "running laps while questioning life choices",
            "dodgeball builds character and bruises", "changing for gym takes forever",
            "sports day brings out secret athletes", "cheering for friends louder than for myself",
            "library books overdue since forever", "quiet library, stomach growls loudly",
            "study room whispers turn into gossip", "flashcards everywhere during exam week",
            "highlighting textbooks like coloring books", "sticky notes covering every wall",
            "revision timetable ignored beautifully", "past papers reveal how much i do not know",
            "tutoring videos at double speed", "whole unit learned in one night",
            "caffeine and panic, exam season fuel", "sleeping early before exams, impossible",
            "results day stomach butterflies", "grades checked with one eye open",
            "one mark away from the next grade, pain", "parents asking about grades at dinner",
            "report card comments say could try harder", "proud of progress nobody else notices",
            "failing a quiz is not failing life", "asking questions feels brave some days",
            "office hours saved my grade", "teacher feedback in red pen everywhere",
            "extra credit hunt begins", "scholarship essays about my whole life",
            "college applications feel like adult homework", "choosing a major at seventeen is wild",
            "career day confused me more", "graduation rehearsal makes it real",
            "cap and gown photos, tears incoming", "yearbook signatures i will keep forever",
            "prom planning drama for months", "dress shopping with friends, chaos and laughter",
            "school dance nerves and sweaty palms", "slow song with my crush, core memory",
            "talent show reveals hidden stars", "school play backstage panic",
            "choir concerts and matching outfits", "debate club taught me to argue politely",
            "robotics club robots with attitude", "coding class errors everywhere",
            "spelling bee pressure is unmatched", "science fair volcano, classic",
            "lunch table politics are real", "cafeteria food surprises daily",
            "trading snacks like currency", "best friend shares fries, true love",
            "vending machine ate my money again", "water fountain line during break",
            "bathroom pass requests feel like negotiations", "hall monitor power trips",
            "detention clock moves slower", "principal office waiting room nerves",
            "fire drill during a test, blessing", "rain during recess ruins plans",
            "snow day announcements, pure joy", "field trip bus songs and snacks",
            "museum trips, gift shop is the highlight", "zoo trip animals smarter than us",
            "camp nights and ghost stories", "school fair games and cotton candy",
            "bake sale brownies disappear fast", "charity drive competition between classes",
            "new student nerves on day one", "finding classrooms in a huge building",
            "getting lost between periods", "older students seem like adults",
            "younger students think we have answers", "senior year feels fast and slow",
            "last first day of school photo", "counting down days until graduation",
            "teachers become mentors by final year", "saying goodbye to favorite teachers hurts",
            "classroom memories in every corner", "desk carvings from students before us",
            "hallway laughter echoes in memory", "school photos with awkward smiles",
            "uniform photos parents treasure", "report cards parents keep forever",
            "trophies in hallway cases", "morning announcements nobody listens to",
            "assembly speeches while half asleep", "assembly floor sitting, legs asleep",
            "friendship bracelets during boring lessons", "inside jokes from class last years",
            "best friend in same class, jackpot", "separated seating plan, tragedy",
            "passing snacks under desks", "sharing earbuds during free period",
            "free period feels like vacation", "study hall naps behind textbooks",
            "phone confiscated, day ruined", "texting under desk, expert level",
            "calculator games during math", "doodling hearts with initials",
            "crush in class makes attendance perfect", "watching the clock every five minutes",
            "last period drags forever", "final bell sprint to freedom",
            "after school snacks taste like victory", "homework pile waiting at home",
            "sunday night homework panic", "school days are long, school years are short"
          ]
        };
        var phraseQueues = {};
        var phraseCategory = "all";

        function nextPhrase(cat) {
          if (!phraseQueues[cat] || phraseQueues[cat].length === 0) {
            var pool = cat === "all"
              ? PHRASES.funny.concat(PHRASES.relatable, PHRASES.sad, PHRASES.love, PHRASES.school)
              : PHRASES[cat].slice();
            for (var i = pool.length - 1; i > 0; i--) {
              var j = Math.floor(Math.random() * (i + 1));
              var t = pool[i]; pool[i] = pool[j]; pool[j] = t;
            }
            // Avoid the same phrase twice in a row across a reshuffle.
            if (pool.length > 1 && pool[pool.length - 1] === textInput.value) {
              var t2 = pool[pool.length - 1];
              pool[pool.length - 1] = pool[0];
              pool[0] = t2;
            }
            phraseQueues[cat] = pool;
          }
          return phraseQueues[cat].pop();
        }

        function fillRandomPhrase() {
          textInput.value = nextPhrase(phraseCategory);
          updatePreview();
        }
        randomPhraseBtn.addEventListener("click", fillRandomPhrase);
        document.querySelectorAll("[data-phrase-cat]").forEach(function (chip) {
          chip.addEventListener("click", function () {
            phraseCategory = chip.getAttribute("data-phrase-cat");
            document.querySelectorAll("[data-phrase-cat]").forEach(function (c) {
              c.classList.toggle("active", c === chip);
            });
            fillRandomPhrase();
          });
        });

        /* ---------- ready backgrounds ----------
           1,200 backgrounds painted procedurally on canvas (24 families
           x 50 palette/seed variants, seeded so the thumbnail matches
           the full render): no stock photos, nothing to license,
           works offline. Full size 1000x1250 (4:5). Clicking one
           runs the exact same preview / options / generate flow as
           an upload. */
        function seededRng(seed) {
          var s = seed % 2147483647;
          if (s <= 0) s += 2147483646;
          return function () {
            s = (s * 16807) % 2147483647;
            return (s - 1) / 2147483646;
          };
        }
        function fillGrad(ctx, w, h, stops, diagonal) {
          var g = diagonal ? ctx.createLinearGradient(0, 0, w, h)
                           : ctx.createLinearGradient(0, 0, 0, h);
          stops.forEach(function (st) { g.addColorStop(st[0], st[1]); });
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, w, h);
        }
        function circ(ctx, x, y, r, color) {
          ctx.fillStyle = color;
          ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        }
        function cloud(ctx, x, y, r, color) {
          ctx.fillStyle = color;
          [[0, 0, 1], [-0.9, 0.18, 0.72], [0.9, 0.18, 0.78], [0.35, -0.32, 0.8], [-0.4, -0.26, 0.66]]
            .forEach(function (p) {
              ctx.beginPath();
              ctx.arc(x + p[0] * r, y + p[1] * r, r * p[2], 0, Math.PI * 2);
              ctx.fill();
            });
          ctx.fillRect(x - r * 1.55, y, r * 3.1, r * 0.62);
        }
        function sparkle(ctx, x, y, r, color) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(x, y - r);
          ctx.quadraticCurveTo(x, y, x + r, y);
          ctx.quadraticCurveTo(x, y, x, y + r);
          ctx.quadraticCurveTo(x, y, x - r, y);
          ctx.quadraticCurveTo(x, y, x, y - r);
          ctx.fill();
        }
        function heart(ctx, x, y, s, color) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(x, y + s * 0.85);
          ctx.bezierCurveTo(x - s * 1.25, y + s * 0.1, x - s * 0.72, y - s * 0.95, x, y - s * 0.3);
          ctx.bezierCurveTo(x + s * 0.72, y - s * 0.95, x + s * 1.25, y + s * 0.1, x, y + s * 0.85);
          ctx.fill();
        }
        function hill(ctx, w, h, baseY, amp, color, phase) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(0, h);
          ctx.lineTo(0, baseY);
          ctx.bezierCurveTo(w * 0.3, baseY - amp, w * (0.55 + phase), baseY + amp * 0.7, w, baseY - amp * 0.4);
          ctx.lineTo(w, h);
          ctx.closePath(); ctx.fill();
        }
        function starField(ctx, w, h, r, n, color) {
          for (var i = 0; i < n; i++) {
            var x = r() * w, y = r() * h, rad = (0.6 + r() * 1.9) * w / 500;
            ctx.globalAlpha = 0.35 + r() * 0.65;
            circ(ctx, x, y, rad, color);
          }
          ctx.globalAlpha = 1;
        }
        function waveLayer(ctx, w, h, baseY, amp, color, phase) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(0, h);
          for (var x = 0; x <= w; x += w / 40) {
            ctx.lineTo(x, baseY + Math.sin(x / w * Math.PI * 3.2 + (phase || 0)) * amp);
          }
          ctx.lineTo(w, h);
          ctx.closePath(); ctx.fill();
        }
        function pine(ctx, x, baseY, s, color) {
          ctx.fillStyle = color;
          for (var i = 0; i < 3; i++) {
            var ww = s * (0.62 - i * 0.15), yy = baseY - i * s * 0.34;
            ctx.beginPath();
            ctx.moveTo(x - ww / 2, yy);
            ctx.lineTo(x + ww / 2, yy);
            ctx.lineTo(x, yy - s * 0.52);
            ctx.closePath(); ctx.fill();
          }
          ctx.fillRect(x - s * 0.045, baseY, s * 0.09, s * 0.16);
        }

        function hsl(h, s, l, a) {
          h = ((h % 360) + 360) % 360;
          return a == null ? "hsl(" + h + "," + s + "%," + l + "%)"
                           : "hsla(" + h + "," + s + "%," + l + "%," + a + ")";
        }
        function blobShape(ctx, x, y, rad, color, r) {
          var pts = [], n = 7, i, ang, rr;
          for (i = 0; i < n; i++) {
            ang = (i / n) * Math.PI * 2;
            rr = rad * (0.72 + r() * 0.5);
            pts.push([x + Math.cos(ang) * rr, y + Math.sin(ang) * rr]);
          }
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo((pts[0][0] + pts[n - 1][0]) / 2, (pts[0][1] + pts[n - 1][1]) / 2);
          for (i = 0; i < n; i++) {
            var p = pts[i], q = pts[(i + 1) % n];
            ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
          }
          ctx.closePath(); ctx.fill();
        }
        function flower(ctx, x, y, s, petal, center) {
          for (var i = 0; i < 6; i++) {
            var ang = (i / 6) * Math.PI * 2;
            circ(ctx, x + Math.cos(ang) * s * 0.62, y + Math.sin(ang) * s * 0.62, s * 0.52, petal);
          }
          circ(ctx, x, y, s * 0.42, center);
        }
        function tri(ctx, x, y, s, rot, color) {
          ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.moveTo(0, -s); ctx.lineTo(s * 0.9, s * 0.75); ctx.lineTo(-s * 0.9, s * 0.75);
          ctx.closePath(); ctx.fill(); ctx.restore();
        }

        /* 24 families x 50 palette/seed variants = 1,200 backgrounds.
           Each variant shifts the family hue (jumping, so neighbours
           differ) and reseeds the layout, so no two look alike. */
        var BG_FAMILIES = [
          { key: "sunset", label: "Sunset", kw: "sunset sky sun evening orange pink", hue: 18, range: 55,
            draw: function (ctx, w, h, r, H) {
              fillGrad(ctx, w, h, [[0, hsl(H + 245, 52, 20)], [0.45, hsl(H + 320, 62, 48)], [0.75, hsl(H + 8, 95, 62)], [1, hsl(H + 28, 100, 68)]]);
              circ(ctx, w * (0.3 + r() * 0.4), h * (0.48 + r() * 0.2), w * 0.16, hsl(H + 38, 100, 82));
              cloud(ctx, w * (0.15 + r() * 0.3), h * 0.26, w * 0.085, "hsla(20,100%,90%,0.7)");
              cloud(ctx, w * (0.6 + r() * 0.3), h * 0.16, w * 0.065, "hsla(340,90%,88%,0.6)");
              hill(ctx, w, h, h * 0.86, h * 0.05, hsl(H + 250, 36, 18), r() * 0.3 - 0.15);
              hill(ctx, w, h, h * 0.93, h * 0.04, hsl(H + 250, 40, 11), r() * 0.3 - 0.15);
            } },
          { key: "ocean", label: "Ocean", kw: "ocean sea waves water blue", hue: 202, range: 45,
            draw: function (ctx, w, h, r, H) {
              fillGrad(ctx, w, h, [[0, hsl(H, 88, 80)], [0.42, hsl(H, 82, 56)], [1, hsl(H + 12, 86, 30)]]);
              circ(ctx, w * (0.15 + r() * 0.7), h * 0.13, w * 0.07, hsl(48, 100, 82));
              cloud(ctx, w * (0.2 + r() * 0.5), h * 0.14, w * 0.07, "rgba(255,255,255,0.92)");
              var ph = r() * 6;
              waveLayer(ctx, w, h, h * 0.5, h * 0.022, "rgba(255,255,255,0.4)", ph);
              waveLayer(ctx, w, h, h * 0.63, h * 0.027, hsl(H + 8, 80, 42, 0.6), ph + 1.4);
              waveLayer(ctx, w, h, h * 0.77, h * 0.03, hsl(H + 10, 84, 32, 0.8), ph + 2.8);
              waveLayer(ctx, w, h, h * 0.9, h * 0.03, hsl(H + 14, 88, 20), ph + 4.2);
            } },
          { key: "galaxy", label: "Galaxy", kw: "galaxy space stars nebula night purple", hue: 265, range: 180,
            draw: function (ctx, w, h, r, H, v) {
              fillGrad(ctx, w, h, [[0, hsl(H, 72, 6)], [0.5, hsl(H + 32, 66, 14)], [1, hsl(H + 64, 62, 23)]], true);
              for (var i = 0; i < 14; i++)
                circ(ctx, r() * w, r() * h, w * (0.08 + r() * 0.2), hsl(H + i * 38, 85, 62, 0.3));
              starField(ctx, w, h, r, 210, "#ffffff");
              for (var j = 0; j < 9; j++) sparkle(ctx, r() * w, r() * h, w * 0.02, "#ffffff");
              if (v % 3 === 0) {
                circ(ctx, w * 0.78, h * 0.2, w * 0.075, hsl(H + 120, 70, 66));
                ctx.strokeStyle = hsl(H + 160, 85, 78, 0.85);
                ctx.lineWidth = w * 0.014;
                ctx.beginPath(); ctx.ellipse(w * 0.78, h * 0.2, w * 0.14, w * 0.04, -0.35, 0, Math.PI * 2); ctx.stroke();
              }
            } },
          { key: "clouds", label: "Pastel Clouds", kw: "pastel clouds sky cute dreamy pink", hue: 210, range: 160,
            draw: function (ctx, w, h, r, H) {
              fillGrad(ctx, w, h, [[0, hsl(H, 92, 82)], [0.55, hsl(H + 52, 92, 87)], [1, hsl(H + 96, 96, 91)]]);
              for (var i = 0; i < 7; i++)
                cloud(ctx, w * (0.12 + r() * 0.76), h * (0.1 + r() * 0.8), w * (0.055 + r() * 0.06),
                      i % 2 ? "rgba(255,255,255,0.94)" : hsl(H + 90, 95, 92, 0.92));
              for (var j = 0; j < 8; j++) sparkle(ctx, r() * w, r() * h, w * 0.02, "rgba(255,255,255,0.95)");
            } },
          { key: "neon", label: "Neon Grid", kw: "neon grid retro vaporwave synthwave", hue: 300, range: 130,
            draw: function (ctx, w, h, r, H) {
              fillGrad(ctx, w, h, [[0, hsl(H + 42, 92, 8)], [0.55, hsl(H + 30, 88, 17)], [1, hsl(H + 42, 92, 8)]]);
              starField(ctx, w, h * 0.5, r, 70, "#e8f4ff");
              circ(ctx, w * 0.5, h * 0.4, w * 0.2, hsl(H, 96, 58));
              ctx.fillStyle = hsl(H + 30, 88, 17);
              for (var i = 0; i < 4; i++) ctx.fillRect(w * 0.28, h * (0.42 + i * 0.045), w * 0.44, h * 0.016);
              ctx.strokeStyle = hsl(H + 180, 100, 66, 0.9);
              ctx.lineWidth = Math.max(1.5, w * 0.004);
              for (var gx = -6; gx <= 6; gx++) {
                ctx.beginPath();
                ctx.moveTo(w * 0.5 + gx * w * 0.045, h * 0.62);
                ctx.lineTo(w * 0.5 + gx * w * 0.22, h);
                ctx.stroke();
              }
              for (var gy = 0; gy < 7; gy++) {
                var yy = h * 0.62 + Math.pow(gy / 6, 1.7) * h * 0.38;
                ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(w, yy); ctx.stroke();
              }
            } },
          { key: "confetti", label: "Confetti", kw: "confetti party celebration birthday fun", hue: 45, range: 180,
            draw: function (ctx, w, h, r, H) {
              fillGrad(ctx, w, h, [[0, hsl(H, 96, 89)], [1, hsl(H + 32, 96, 79)]]);
              for (var i = 0; i < 120; i++) {
                ctx.save();
                ctx.translate(r() * w, r() * h);
                ctx.rotate(r() * Math.PI);
                ctx.fillStyle = hsl(H + i * 47, 86, 57);
                if (i % 3 === 0) { ctx.beginPath(); ctx.arc(0, 0, w * 0.011, 0, Math.PI * 2); ctx.fill(); }
                else ctx.fillRect(-w * 0.016, -w * 0.006, w * 0.032, w * 0.012);
                ctx.restore();
              }
            } },
          { key: "hearts", label: "Hearts", kw: "hearts love pink valentine cute", hue: 340, range: 45,
            draw: function (ctx, w, h, r, H) {
              fillGrad(ctx, w, h, [[0, hsl(H, 92, 89)], [1, hsl(H + 16, 92, 78)]]);
              var step = w / 4.4;
              for (var y = 0; y < 6; y++) for (var x = 0; x < 5; x++) {
                var cols = [hsl(H, 86, 60), hsl(H + 14, 88, 70), hsl(H - 12, 82, 52), "rgba(255,255,255,0.88)"];
                heart(ctx, step * (x + 0.45) + (y % 2 ? step * 0.3 : 0), step * (y + 0.6),
                      w * (0.04 + ((x + y) % 3) * 0.006), cols[(x + y * 2) % 4]);
              }
            } },
          { key: "mountains", label: "Mountains", kw: "mountains peaks nature moody dark", hue: 260, range: 90,
            draw: function (ctx, w, h, r, H) {
              fillGrad(ctx, w, h, [[0, hsl(H, 46, 12)], [0.55, hsl(H + 42, 46, 29)], [1, hsl(H + 74, 52, 43)]]);
              circ(ctx, w * (0.3 + r() * 0.4), h * 0.3, w * 0.12, hsl(H + 80, 60, 88));
              starField(ctx, w, h * 0.45, r, 50, "#ffffff");
              function ridge(baseY, peakY, color) {
                ctx.fillStyle = color;
                ctx.beginPath();
                ctx.moveTo(0, h); ctx.lineTo(0, baseY);
                var peaks = 3 + Math.floor(r() * 2);
                for (var i = 0; i < peaks; i++) {
                  ctx.lineTo(w * ((i + 0.5) / peaks) + (r() - 0.5) * w * 0.08, peakY + r() * h * 0.1);
                  ctx.lineTo(w * ((i + 1) / peaks), baseY - r() * h * 0.05);
                }
                ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
              }
              ridge(h * 0.72, h * 0.44, hsl(H + 20, 38, 20));
              ridge(h * 0.87, h * 0.62, hsl(H + 10, 42, 11));
            } },
          { key: "rain", label: "Rain", kw: "rain rainy storm clouds sad grey", hue: 215, range: 60,
            draw: function (ctx, w, h, r, H) {
              fillGrad(ctx, w, h, [[0, hsl(H, 30, 44)], [0.6, hsl(H, 34, 30)], [1, hsl(H, 38, 20)]]);
              cloud(ctx, w * (0.22 + r() * 0.2), h * 0.15, w * 0.13, hsl(H, 26, 84, 0.92));
              cloud(ctx, w * (0.62 + r() * 0.2), h * 0.11, w * 0.11, hsl(H, 24, 76, 0.88));
              ctx.strokeStyle = hsl(H + 10, 85, 82, 0.65);
              ctx.lineWidth = Math.max(1.5, w * 0.004);
              ctx.lineCap = "round";
              for (var i = 0; i < 95; i++) {
                var x = r() * w, y = h * 0.24 + r() * h * 0.7, len = h * (0.03 + r() * 0.035);
                ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - len * 0.22, y + len); ctx.stroke();
              }
              for (var j = 0; j < 5; j++) {
                ctx.fillStyle = hsl(H, 60, 70, 0.35);
                ctx.beginPath();
                ctx.ellipse(r() * w, h * (0.92 + r() * 0.06), w * (0.08 + r() * 0.1), h * 0.014, 0, 0, Math.PI * 2);
                ctx.fill();
              }
            } },
          { key: "bubbles", label: "Bubbles", kw: "bubbles underwater sea circles blue", hue: 195, range: 160,
            draw: function (ctx, w, h, r, H) {
              fillGrad(ctx, w, h, [[0, hsl(H, 82, 46)], [0.55, hsl(H + 18, 84, 32)], [1, hsl(H + 30, 86, 18)]]);
              ctx.fillStyle = "rgba(220,250,255,0.15)";
              for (var i = 0; i < 4; i++) {
                ctx.beginPath();
                ctx.moveTo(w * (0.04 + i * 0.26), 0);
                ctx.lineTo(w * (0.16 + i * 0.26), 0);
                ctx.lineTo(w * (0.32 + i * 0.26), h);
                ctx.lineTo(w * (0.06 + i * 0.26), h);
                ctx.closePath(); ctx.fill();
              }
              for (var j = 0; j < 44; j++) {
                var x = r() * w, y = r() * h, rad = w * (0.01 + r() * 0.04);
                ctx.strokeStyle = "rgba(225,250,255,0.8)";
                ctx.lineWidth = Math.max(1.5, w * 0.0035);
                ctx.beginPath(); ctx.arc(x, y, rad, 0, Math.PI * 2); ctx.stroke();
                circ(ctx, x - rad * 0.35, y - rad * 0.35, rad * 0.22, "rgba(255,255,255,0.85)");
              }
            } },
          { key: "checker", label: "Retro Checker", kw: "retro checker checkered vintage pattern", hue: 38, range: 180,
            draw: function (ctx, w, h, r, H, v) {
              var n = 5 + (v % 3), size = w / n, rows = Math.ceil(h / size);
              for (var y = 0; y < rows; y++) for (var x = 0; x < n; x++) {
                ctx.fillStyle = (x + y) % 2 ? hsl(H, 76, 62) : hsl(H + 42, 92, 93);
                ctx.fillRect(x * size, y * size, size + 1, size + 1);
              }
              circ(ctx, w * 0.5, h * (0.36 + (v % 4) * 0.07), w * 0.2, hsl(H + 180, 82, 58, 0.9));
              circ(ctx, w * 0.5, h * (0.36 + (v % 4) * 0.07), w * 0.13, hsl(H + 215, 90, 78, 0.92));
            } },
          { key: "flowers", label: "Flowers", kw: "flowers floral garden spring cute", hue: 330, range: 160,
            draw: function (ctx, w, h, r, H) {
              fillGrad(ctx, w, h, [[0, hsl(H + 130, 62, 90)], [1, hsl(H + 90, 66, 82)]]);
              for (var i = 0; i < 22; i++) {
                var x = r() * w, y = r() * h, s = w * (0.035 + r() * 0.05);
                ctx.save(); ctx.translate(x + s, y + s * 0.7); ctx.rotate(r() * 3);
                ctx.fillStyle = hsl(135, 48, 52, 0.8);
                ctx.beginPath(); ctx.ellipse(0, 0, s * 0.85, s * 0.34, 0, 0, Math.PI * 2); ctx.fill();
                ctx.restore();
                flower(ctx, x, y, s, hsl(H + i * 31, 86, 72), hsl(46, 96, 62));
              }
            } },
          { key: "forest", label: "Pine Forest", kw: "forest pine trees nature green night", hue: 160, range: 50,
            draw: function (ctx, w, h, r, H) {
              fillGrad(ctx, w, h, [[0, hsl(H, 56, 10)], [0.6, hsl(H, 52, 19)], [1, hsl(H + 8, 50, 27)]]);
              circ(ctx, w * (0.15 + r() * 0.7), h * 0.14, w * 0.06, hsl(46, 70, 90));
              starField(ctx, w, h * 0.5, r, 65, "#e2fff0");
              hill(ctx, w, h, h * 0.78, h * 0.04, hsl(H, 48, 16), r() * 0.2 - 0.1);
              for (var i = 0; i < 9; i++)
                pine(ctx, w * (0.05 + i * 0.115), h * (0.87 + (i % 3) * 0.04), w * (0.24 + r() * 0.14), hsl(H, 55, 8));
              ctx.fillStyle = hsl(H, 58, 6); ctx.fillRect(0, h * 0.94, w, h * 0.06);
            } },
          { key: "city", label: "City Night", kw: "city night buildings lights urban skyline", hue: 230, range: 90,
            draw: function (ctx, w, h, r, H) {
              fillGrad(ctx, w, h, [[0, hsl(H, 62, 9)], [0.6, hsl(H + 36, 56, 20)], [1, hsl(H + 60, 52, 30)]]);
              circ(ctx, w * (0.15 + r() * 0.7), h * 0.13, w * 0.055, hsl(48, 80, 90));
              starField(ctx, w, h * 0.45, r, 70, "#ffffff");
              function row(baseY, minH, maxH, color, lit) {
                var x = -w * 0.02;
                while (x < w) {
                  var bw = w * (0.11 + r() * 0.13), bh = h * (minH + r() * (maxH - minH));
                  ctx.fillStyle = color;
                  ctx.fillRect(x, baseY - bh, bw, bh);
                  if (lit) {
                    for (var wy = baseY - bh + h * 0.03; wy < baseY - h * 0.03; wy += h * 0.045)
                      for (var wx = x + bw * 0.16; wx < x + bw * 0.85; wx += bw * 0.28)
                        if (r() > 0.45) { ctx.fillStyle = hsl(46, 96, 70, 0.95); ctx.fillRect(wx, wy, bw * 0.14, h * 0.022); }
                  }
                  x += bw + w * 0.012;
                }
              }
              row(h * 0.94, 0.3, 0.58, hsl(H, 42, 17), true);
              row(h, 0.16, 0.36, hsl(H, 48, 7), true);
            } },
          { key: "blobs", label: "Abstract Blobs", kw: "abstract blobs gradient aesthetic shapes", hue: 270, range: 180,
            draw: function (ctx, w, h, r, H) {
              fillGrad(ctx, w, h, [[0, hsl(H, 86, 89)], [1, hsl(H + 62, 86, 80)]], true);
              for (var i = 0; i < 8; i++)
                blobShape(ctx, r() * w, r() * h, w * (0.14 + r() * 0.2), hsl(H + i * 52, 82, 63, 0.72), r);
              for (var j = 0; j < 10; j++) sparkle(ctx, r() * w, r() * h, w * 0.02, "rgba(255,255,255,0.9)");
            } },
          { key: "stripes", label: "Stripes", kw: "stripes striped pattern lines retro", hue: 200, range: 180,
            draw: function (ctx, w, h, r, H, v) {
              ctx.fillStyle = hsl(H, 80, 90); ctx.fillRect(0, 0, w, h);
              ctx.save();
              ctx.translate(w / 2, h / 2);
              ctx.rotate((v % 4) * 0.42 - 0.6);
              var sw = w * (0.09 + (v % 3) * 0.03);
              for (var i = -14; i < 14; i++) {
                ctx.fillStyle = hsl(H + (i + 14) * 36, 82, 64);
                ctx.fillRect(i * sw, -h, sw * 0.62, h * 2);
              }
              ctx.restore();
              circ(ctx, w * 0.5, h * 0.44, w * 0.17, "rgba(255,255,255,0.35)");
            } },
          { key: "polka", label: "Polka Dots", kw: "polka dots pattern cute circles", hue: 150, range: 180,
            draw: function (ctx, w, h, r, H, v) {
              fillGrad(ctx, w, h, [[0, hsl(H, 72, 87)], [1, hsl(H + 36, 72, 78)]]);
              var step = w / (4 + (v % 3));
              for (var y = 0; y < 9; y++) for (var x = 0; x < 7; x++)
                circ(ctx, step * (x + 0.5) + (y % 2 ? step * 0.3 : -step * 0.04), step * (y + 0.55),
                     step * 0.27, hsl(H + (x + y * 2) * 44, 84, 64, 0.88));
            } },
          { key: "beach", label: "Beach", kw: "beach sand sea summer sun umbrella", hue: 192, range: 35,
            draw: function (ctx, w, h, r, H) {
              fillGrad(ctx, w, h, [[0, hsl(H, 92, 74)], [0.45, hsl(H, 88, 86)], [0.46, hsl(H, 84, 56)], [0.68, hsl(H + 8, 86, 44)], [0.69, hsl(44, 88, 80)], [1, hsl(38, 84, 68)]]);
              circ(ctx, w * (0.15 + r() * 0.7), h * 0.14, w * 0.075, hsl(48, 100, 80));
              cloud(ctx, w * (0.25 + r() * 0.45), h * 0.16, w * 0.065, "rgba(255,255,255,0.95)");
              waveLayer(ctx, w, h, h * 0.68, h * 0.012, "rgba(255,255,255,0.75)", r() * 6);
              var ux = w * (0.3 + r() * 0.4), uy = h * 0.8;
              ctx.strokeStyle = hsl(28, 55, 36); ctx.lineWidth = w * 0.012; ctx.lineCap = "round";
              ctx.beginPath(); ctx.moveTo(ux, uy); ctx.lineTo(ux + w * 0.05, uy + h * 0.13); ctx.stroke();
              for (var i = 0; i < 6; i++) {
                ctx.fillStyle = i % 2 ? "#ffffff" : hsl(H + 165, 86, 60);
                ctx.beginPath();
                ctx.moveTo(ux, uy);
                ctx.arc(ux, uy, w * 0.21, Math.PI + (i / 6) * Math.PI, Math.PI + ((i + 1) / 6) * Math.PI);
                ctx.closePath(); ctx.fill();
              }
              circ(ctx, w * 0.8, h * 0.9, w * 0.055, hsl(H + 165, 88, 62));
              circ(ctx, w * 0.8, h * 0.9, w * 0.028, "#ffffff");
            } },
          { key: "planets", label: "Planets", kw: "space planets planet stars astronaut", hue: 250, range: 180,
            draw: function (ctx, w, h, r, H) {
              fillGrad(ctx, w, h, [[0, hsl(H, 66, 7)], [1, hsl(H + 50, 60, 18)]], true);
              starField(ctx, w, h, r, 180, "#ffffff");
              var px = w * (0.35 + r() * 0.3), py = h * (0.34 + r() * 0.18), pr = w * 0.24;
              ctx.save();
              ctx.beginPath(); ctx.arc(px, py, pr, 0, Math.PI * 2); ctx.clip();
              ctx.fillStyle = hsl(H + 45, 72, 62); ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
              for (var i = 0; i < 6; i++) {
                ctx.fillStyle = hsl(H + 45 + i * 26, 74, 50 + (i % 3) * 9, 0.75);
                ctx.fillRect(px - pr, py - pr + (i / 6) * pr * 2, pr * 2, pr * 0.2);
              }
              ctx.restore();
              ctx.strokeStyle = hsl(H + 150, 88, 78, 0.9);
              ctx.lineWidth = w * 0.028;
              ctx.beginPath(); ctx.ellipse(px, py, pr * 1.55, pr * 0.42, -0.32, 0, Math.PI * 2); ctx.stroke();
              circ(ctx, w * 0.16, h * 0.78, w * 0.07, hsl(H + 190, 76, 64));
              circ(ctx, w * 0.85, h * 0.82, w * 0.05, hsl(H + 280, 80, 68));
              circ(ctx, w * 0.82, h * 0.13, w * 0.04, hsl(48, 85, 88));
            } },
          { key: "geometric", label: "Geometric", kw: "geometric shapes triangles pattern abstract", hue: 210, range: 180,
            draw: function (ctx, w, h, r, H) {
              fillGrad(ctx, w, h, [[0, hsl(H, 72, 92)], [1, hsl(H + 44, 72, 84)]]);
              for (var i = 0; i < 26; i++) {
                var x = r() * w, y = r() * h, s = w * (0.035 + r() * 0.075), c = hsl(H + i * 41, 84, 60, 0.9);
                if (i % 4 === 0) tri(ctx, x, y, s, r() * 3, c);
                else if (i % 4 === 1) circ(ctx, x, y, s * 0.8, c);
                else if (i % 4 === 2) {
                  ctx.save(); ctx.translate(x, y); ctx.rotate(r() * 3);
                  ctx.fillStyle = c; ctx.fillRect(-s * 0.8, -s * 0.8, s * 1.6, s * 1.6);
                  ctx.restore();
                } else {
                  ctx.fillStyle = c;
                  ctx.beginPath(); ctx.arc(x, y, s, Math.PI, 0); ctx.closePath(); ctx.fill();
                }
              }
            } },
          { key: "rainbow", label: "Rainbow", kw: "rainbow pastel sky clouds cute", hue: 0, range: 180,
            draw: function (ctx, w, h, r, H) {
              fillGrad(ctx, w, h, [[0, hsl(H + 200, 84, 93)], [1, hsl(H + 300, 88, 92)]]);
              for (var i = 0; i < 7; i++) {
                ctx.strokeStyle = hsl(H + i * 46, 92, 72);
                ctx.lineWidth = w * 0.055;
                ctx.beginPath();
                ctx.arc(w * 0.5, h * 0.74, w * (0.46 - i * 0.055), Math.PI, 0);
                ctx.stroke();
              }
              cloud(ctx, w * 0.12, h * 0.74, w * 0.085, "#ffffff");
              cloud(ctx, w * 0.88, h * 0.74, w * 0.085, "#ffffff");
              circ(ctx, w * (0.14 + r() * 0.7), h * 0.13, w * 0.06, hsl(48, 100, 72));
              for (var j = 0; j < 7; j++) sparkle(ctx, r() * w, r() * h * 0.6, w * 0.018, hsl(H + j * 50, 90, 66));
            } },
          { key: "aurora", label: "Aurora", kw: "aurora gradient glow northern lights aesthetic", hue: 155, range: 180,
            draw: function (ctx, w, h, r, H) {
              fillGrad(ctx, w, h, [[0, hsl(H + 130, 62, 8)], [0.6, hsl(H + 80, 58, 15)], [1, hsl(H + 40, 55, 22)]]);
              starField(ctx, w, h * 0.75, r, 150, "#ffffff");
              ctx.lineCap = "round";
              for (var i = 0; i < 4; i++) {
                ctx.strokeStyle = hsl(H + i * 34, 92, 64, 0.34);
                ctx.lineWidth = w * (0.07 + i * 0.025);
                var yy = h * (0.2 + i * 0.11), ph = r() * 6;
                ctx.beginPath();
                for (var x = -w * 0.1; x <= w * 1.1; x += w / 24) {
                  var y2 = yy + Math.sin(x / w * 4.4 + ph) * h * 0.07;
                  if (x === -w * 0.1) ctx.moveTo(x, y2); else ctx.lineTo(x, y2);
                }
                ctx.stroke();
              }
              hill(ctx, w, h, h * 0.9, h * 0.045, hsl(H + 120, 45, 9), r() * 0.2 - 0.1);
              for (var j = 0; j < 6; j++) pine(ctx, w * (0.08 + j * 0.17), h * 0.97, w * 0.2, hsl(H + 120, 48, 6));
            } },
          { key: "snow", label: "Snow", kw: "snow winter christmas cold flakes", hue: 212, range: 50,
            draw: function (ctx, w, h, r, H) {
              fillGrad(ctx, w, h, [[0, hsl(H, 66, 68)], [0.55, hsl(H, 62, 82)], [1, hsl(H, 58, 92)]]);
              circ(ctx, w * (0.15 + r() * 0.7), h * 0.13, w * 0.06, hsl(48, 85, 92));
              hill(ctx, w, h, h * 0.74, h * 0.05, hsl(H, 55, 94), r() * 0.2 - 0.1);
              for (var i = 0; i < 6; i++)
                pine(ctx, w * (0.08 + i * 0.17), h * (0.84 + (i % 2) * 0.05), w * (0.22 + r() * 0.1), hsl(158, 42, 26));
              hill(ctx, w, h, h * 0.92, h * 0.035, "#ffffff", r() * 0.2 - 0.1);
              for (var j = 0; j < 110; j++)
                circ(ctx, r() * w, r() * h, w * (0.005 + r() * 0.012), "rgba(255,255,255,0.92)");
            } },
          { key: "desert", label: "Desert", kw: "desert dunes sand cactus warm", hue: 32, range: 30,
            draw: function (ctx, w, h, r, H) {
              fillGrad(ctx, w, h, [[0, hsl(H + 20, 96, 82)], [0.45, hsl(H + 8, 94, 68)], [1, hsl(H, 90, 58)]]);
              circ(ctx, w * (0.2 + r() * 0.6), h * 0.18, w * 0.1, hsl(46, 100, 86));
              hill(ctx, w, h, h * 0.54, h * 0.09, hsl(H, 78, 56), r() * 0.3 - 0.15);
              hill(ctx, w, h, h * 0.71, h * 0.08, hsl(H - 4, 76, 46), r() * 0.3 - 0.15);
              hill(ctx, w, h, h * 0.88, h * 0.06, hsl(H - 8, 74, 37), r() * 0.3 - 0.15);
              var cx = w * (0.18 + r() * 0.6), cy = h * 0.86, s = w * 0.16;
              ctx.fillStyle = hsl(152, 38, 25);
              ctx.fillRect(cx - s * 0.14, cy - s, s * 0.28, s);
              circ(ctx, cx, cy - s, s * 0.14, hsl(152, 38, 25));
              ctx.fillRect(cx - s * 0.52, cy - s * 0.72, s * 0.2, s * 0.42);
              ctx.fillRect(cx - s * 0.52, cy - s * 0.42, s * 0.4, s * 0.2);
              ctx.fillRect(cx + s * 0.32, cy - s * 0.86, s * 0.2, s * 0.5);
              ctx.fillRect(cx + s * 0.12, cy - s * 0.46, s * 0.4, s * 0.2);
            } }
        ];

        /* Interleave families round-robin: the first screen (and every
           row after it) mixes families and palettes, never a run of
           the same family. */
        var BACKGROUNDS = [];
        for (var bv = 0; bv < 50; bv++) {
          BG_FAMILIES.forEach(function (fam, fi) {
            var shift = bv === 0 ? 0 : ((bv * 53) % (fam.range * 2 + 1)) - fam.range;
            BACKGROUNDS.push({
              id: fam.key + "-" + (bv + 1),
              name: fam.label,
              family: fam.label,
              kw: fam.kw,
              seed: 7000 + fi * 1009 + bv * 137,
              draw: (function (f, hue, variant) {
                return function (ctx, w, h, r) { f.draw(ctx, w, h, r, hue, variant); };
              })(fam, fam.hue + shift, bv)
            });
          });
        }

        function paintBackground(bg, canvas) {
          var ctx = canvas.getContext("2d");
          bg.draw(ctx, canvas.width, canvas.height, seededRng(bg.seed));
        }

        /* Thumbnails paint lazily as they scroll into the grid, so
           opening the page only paints the first visible row. */
        var bgObserver = ("IntersectionObserver" in window)
          ? new IntersectionObserver(function (entries) {
              entries.forEach(function (en) {
                if (en.isIntersecting && en.target._paintBg) {
                  en.target._paintBg();
                  en.target._paintBg = null;
                  bgObserver.unobserve(en.target);
                }
              });
            }, { root: bgGrid, rootMargin: "240px" })
          : null;

        var bgShown = 60;
        function filteredBackgrounds() {
          var tokens = bgSearch.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
          if (!tokens.length) return BACKGROUNDS;
          return BACKGROUNDS.filter(function (bg) {
            var hay = (bg.name + " " + bg.kw).toLowerCase();
            return tokens.every(function (t) { return hay.indexOf(t) !== -1; });
          });
        }

        function renderBackgrounds() {
          var list = filteredBackgrounds();
          bgGrid.innerHTML = "";
          if (list.length === 0) {
            bgStatus.textContent = "No backgrounds match \u201C" + bgSearch.value.trim() + "\u201D \u2014 try sunset, galaxy, hearts\u2026";
            bgStatus.hidden = false;
          } else {
            bgStatus.hidden = true;
          }
          list.slice(0, bgShown).forEach(function (bg) {
            var btn = document.createElement("button");
            btn.type = "button";
            btn.className = "bg-thumb" + (bg.id === selectedBgId ? " selected" : "");
            btn.title = bg.name;
            btn.setAttribute("aria-label", "Use background: " + bg.name);
            btn.setAttribute("aria-pressed", String(bg.id === selectedBgId));
            btn.setAttribute("data-family", bg.family);
            var thumb = document.createElement("canvas");
            thumb.width = 160;
            thumb.height = 200;
            var label = document.createElement("span");
            label.className = "bg-name";
            label.textContent = bg.name;
            btn.appendChild(thumb);
            btn.appendChild(label);
            btn.addEventListener("click", function () { pickBackground(bg, btn); });
            bgGrid.appendChild(btn);
            if (bgObserver) {
              thumb._paintBg = function () { paintBackground(bg, thumb); };
              bgObserver.observe(thumb);
            } else {
              paintBackground(bg, thumb);
            }
          });
          bgMore.hidden = bgShown >= list.length;
          bgMore.textContent = "Show more";
        }
        bgSearch.addEventListener("input", function () { bgShown = 60; renderBackgrounds(); });
        bgMore.addEventListener("click", function () { bgShown += 60; renderBackgrounds(); });
        renderBackgrounds();

        function pickBackground(bg, btn) {
          var canvas = document.createElement("canvas");
          canvas.width = 1000;
          canvas.height = 1250;
          paintBackground(bg, canvas);
          canvas.toBlob(function (blob) {
            if (!blob) { showToast("Could not load that background \u2014 try another."); return; }
            var url = URL.createObjectURL(blob);
            var img = new Image();
            img.onload = function () {
              clearBgSelection();
              selectedBgId = bg.id;
              btn.classList.add("selected");
              btn.setAttribute("aria-pressed", "true");
              setUploadedImage(img, url);
              var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
              preview.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
            };
            img.onerror = function () {
              URL.revokeObjectURL(url);
              showToast("Could not load that background \u2014 try another.");
            };
            img.src = url;
          }, "image/png");
        }

        /* ---------- whisper aesthetic images ----------
           1,024 whisper-style photos (soft aesthetic, coquette
           pink, dark, anime, cute cat/plush, mirror selfie, cherry
           blossom, Y2K...) sourced at build time from Pexels free
           stock and bundled locally in two sizes: light 480px WebP
           thumbnails under assets/whisper/ for the grid, and a
           ~1000px-wide WebP under assets/whisper-full/ that loads
           when an image is picked, so Generate / Download
           come out at full quality. The set is deduped at build
           time (perceptual-hash + same-shoot series filtering), so
           no model/outfit/scene repeats. No runtime fetch: the
           grid renders instantly and works offline, search filters
           this local list by category/keywords, and a picked image
           loads from its same-origin asset path so the canvas stays
           clean for Generate / Download. Categories are interleaved
           round-robin so the first screen mixes styles. */
        var WHISPER_CATS = [["Soft Aesthetic", "aesthetic soft portrait girl dreamy whisper cute"], ["Coquette Pink", "coquette pink bow ribbon cute aesthetic girl ballet lace pearl"], ["Dark Aesthetic", "dark moody aesthetic portrait girl shadow night gothic emo"], ["Anime Girl", "anime girl cosplay figure manga kawaii cute aesthetic"], ["Cute Cat", "cute cat kitten aesthetic pink bow"], ["Plush Cute", "plush teddy bunny cute pink aesthetic stuffed toy kawaii"], ["Mirror Selfie", "mirror selfie aesthetic girl phone portrait"], ["Cherry Blossom", "cherry blossom pink flowers sakura aesthetic cute spring"], ["Y2K Grunge", "y2k grunge fashion aesthetic girl retro film vintage"], ["Fairy Angel", "fairy angel wings aesthetic girl dreamy princess mermaid"], ["Kawaii Cute", "kawaii cute pink aesthetic pastel girl sweet"], ["Night Aesthetic", "night aesthetic dark stars moon city lights portrait"]];
        var WHISPER_DATA = [
          [0, "0001-soft-aesthetic.webp"],[1, "0002-coquette-pink.webp"],[2, "0003-dark-aesthetic.webp"],[3, "0004-anime-girl.webp"],[4, "0005-cute-cat.webp"],[5, "0006-plush-cute.webp"],
          [6, "0007-mirror-selfie.webp"],[7, "0008-cherry-blossom.webp"],[8, "0009-y2k-grunge.webp"],[9, "0010-fairy-angel.webp"],[10, "0011-kawaii-cute.webp"],[11, "0012-night-aesthetic.webp"],
          [0, "0013-soft-aesthetic.webp"],[1, "0014-coquette-pink.webp"],[2, "0015-dark-aesthetic.webp"],[3, "0016-anime-girl.webp"],[4, "0017-cute-cat.webp"],[5, "0018-plush-cute.webp"],
          [6, "0019-mirror-selfie.webp"],[7, "0020-cherry-blossom.webp"],[8, "0021-y2k-grunge.webp"],[9, "0022-fairy-angel.webp"],[10, "0023-kawaii-cute.webp"],[11, "0024-night-aesthetic.webp"],
          [0, "0025-soft-aesthetic.webp"],[1, "0026-coquette-pink.webp"],[2, "0027-dark-aesthetic.webp"],[3, "0028-anime-girl.webp"],[4, "0029-cute-cat.webp"],[5, "0030-plush-cute.webp"],
          [6, "0031-mirror-selfie.webp"],[7, "0032-cherry-blossom.webp"],[8, "0033-y2k-grunge.webp"],[9, "0034-fairy-angel.webp"],[10, "0035-kawaii-cute.webp"],[11, "0036-night-aesthetic.webp"],
          [0, "0037-soft-aesthetic.webp"],[1, "0038-coquette-pink.webp"],[2, "0039-dark-aesthetic.webp"],[3, "0040-anime-girl.webp"],[4, "0041-cute-cat.webp"],[5, "0042-plush-cute.webp"],
          [6, "0043-mirror-selfie.webp"],[7, "0044-cherry-blossom.webp"],[8, "0045-y2k-grunge.webp"],[9, "0046-fairy-angel.webp"],[10, "0047-kawaii-cute.webp"],[11, "0048-night-aesthetic.webp"],
          [0, "0049-soft-aesthetic.webp"],[1, "0050-coquette-pink.webp"],[2, "0051-dark-aesthetic.webp"],[3, "0052-anime-girl.webp"],[4, "0053-cute-cat.webp"],[5, "0054-plush-cute.webp"],
          [6, "0055-mirror-selfie.webp"],[7, "0056-cherry-blossom.webp"],[8, "0057-y2k-grunge.webp"],[9, "0058-fairy-angel.webp"],[10, "0059-kawaii-cute.webp"],[11, "0060-night-aesthetic.webp"],
          [0, "0061-soft-aesthetic.webp"],[1, "0062-coquette-pink.webp"],[2, "0063-dark-aesthetic.webp"],[3, "0064-anime-girl.webp"],[4, "0065-cute-cat.webp"],[5, "0066-plush-cute.webp"],
          [6, "0067-mirror-selfie.webp"],[7, "0068-cherry-blossom.webp"],[8, "0069-y2k-grunge.webp"],[9, "0070-fairy-angel.webp"],[10, "0071-kawaii-cute.webp"],[11, "0072-night-aesthetic.webp"],
          [0, "0073-soft-aesthetic.webp"],[1, "0074-coquette-pink.webp"],[2, "0075-dark-aesthetic.webp"],[3, "0076-anime-girl.webp"],[4, "0077-cute-cat.webp"],[5, "0078-plush-cute.webp"],
          [6, "0079-mirror-selfie.webp"],[7, "0080-cherry-blossom.webp"],[8, "0081-y2k-grunge.webp"],[9, "0082-fairy-angel.webp"],[10, "0083-kawaii-cute.webp"],[11, "0084-night-aesthetic.webp"],
          [0, "0085-soft-aesthetic.webp"],[1, "0086-coquette-pink.webp"],[2, "0087-dark-aesthetic.webp"],[3, "0088-anime-girl.webp"],[4, "0089-cute-cat.webp"],[5, "0090-plush-cute.webp"],
          [6, "0091-mirror-selfie.webp"],[7, "0092-cherry-blossom.webp"],[8, "0093-y2k-grunge.webp"],[9, "0094-fairy-angel.webp"],[10, "0095-kawaii-cute.webp"],[11, "0096-night-aesthetic.webp"],
          [0, "0097-soft-aesthetic.webp"],[1, "0098-coquette-pink.webp"],[2, "0099-dark-aesthetic.webp"],[3, "0100-anime-girl.webp"],[4, "0101-cute-cat.webp"],[5, "0102-plush-cute.webp"],
          [6, "0103-mirror-selfie.webp"],[7, "0104-cherry-blossom.webp"],[8, "0105-y2k-grunge.webp"],[9, "0106-fairy-angel.webp"],[10, "0107-kawaii-cute.webp"],[11, "0108-night-aesthetic.webp"],
          [0, "0109-soft-aesthetic.webp"],[1, "0110-coquette-pink.webp"],[2, "0111-dark-aesthetic.webp"],[3, "0112-anime-girl.webp"],[4, "0113-cute-cat.webp"],[5, "0114-plush-cute.webp"],
          [6, "0115-mirror-selfie.webp"],[7, "0116-cherry-blossom.webp"],[8, "0117-y2k-grunge.webp"],[9, "0118-fairy-angel.webp"],[10, "0119-kawaii-cute.webp"],[11, "0120-night-aesthetic.webp"],
          [0, "0121-soft-aesthetic.webp"],[1, "0122-coquette-pink.webp"],[2, "0123-dark-aesthetic.webp"],[3, "0124-anime-girl.webp"],[4, "0125-cute-cat.webp"],[5, "0126-plush-cute.webp"],
          [6, "0127-mirror-selfie.webp"],[7, "0128-cherry-blossom.webp"],[8, "0129-y2k-grunge.webp"],[9, "0130-fairy-angel.webp"],[10, "0131-kawaii-cute.webp"],[11, "0132-night-aesthetic.webp"],
          [0, "0133-soft-aesthetic.webp"],[1, "0134-coquette-pink.webp"],[2, "0135-dark-aesthetic.webp"],[3, "0136-anime-girl.webp"],[4, "0137-cute-cat.webp"],[5, "0138-plush-cute.webp"],
          [6, "0139-mirror-selfie.webp"],[7, "0140-cherry-blossom.webp"],[8, "0141-y2k-grunge.webp"],[9, "0142-fairy-angel.webp"],[10, "0143-kawaii-cute.webp"],[11, "0144-night-aesthetic.webp"],
          [0, "0145-soft-aesthetic.webp"],[1, "0146-coquette-pink.webp"],[2, "0147-dark-aesthetic.webp"],[3, "0148-anime-girl.webp"],[4, "0149-cute-cat.webp"],[5, "0150-plush-cute.webp"],
          [6, "0151-mirror-selfie.webp"],[7, "0152-cherry-blossom.webp"],[8, "0153-y2k-grunge.webp"],[9, "0154-fairy-angel.webp"],[10, "0155-kawaii-cute.webp"],[11, "0156-night-aesthetic.webp"],
          [0, "0157-soft-aesthetic.webp"],[1, "0158-coquette-pink.webp"],[2, "0159-dark-aesthetic.webp"],[3, "0160-anime-girl.webp"],[4, "0161-cute-cat.webp"],[5, "0162-plush-cute.webp"],
          [6, "0163-mirror-selfie.webp"],[7, "0164-cherry-blossom.webp"],[8, "0165-y2k-grunge.webp"],[9, "0166-fairy-angel.webp"],[10, "0167-kawaii-cute.webp"],[11, "0168-night-aesthetic.webp"],
          [0, "0169-soft-aesthetic.webp"],[1, "0170-coquette-pink.webp"],[2, "0171-dark-aesthetic.webp"],[3, "0172-anime-girl.webp"],[4, "0173-cute-cat.webp"],[5, "0174-plush-cute.webp"],
          [6, "0175-mirror-selfie.webp"],[7, "0176-cherry-blossom.webp"],[8, "0177-y2k-grunge.webp"],[9, "0178-fairy-angel.webp"],[10, "0179-kawaii-cute.webp"],[11, "0180-night-aesthetic.webp"],
          [0, "0181-soft-aesthetic.webp"],[1, "0182-coquette-pink.webp"],[2, "0183-dark-aesthetic.webp"],[3, "0184-anime-girl.webp"],[4, "0185-cute-cat.webp"],[5, "0186-plush-cute.webp"],
          [6, "0187-mirror-selfie.webp"],[7, "0188-cherry-blossom.webp"],[8, "0189-y2k-grunge.webp"],[9, "0190-fairy-angel.webp"],[10, "0191-kawaii-cute.webp"],[11, "0192-night-aesthetic.webp"],
          [0, "0193-soft-aesthetic.webp"],[1, "0194-coquette-pink.webp"],[2, "0195-dark-aesthetic.webp"],[3, "0196-anime-girl.webp"],[4, "0197-cute-cat.webp"],[5, "0198-plush-cute.webp"],
          [6, "0199-mirror-selfie.webp"],[7, "0200-cherry-blossom.webp"],[8, "0201-y2k-grunge.webp"],[9, "0202-fairy-angel.webp"],[10, "0203-kawaii-cute.webp"],[11, "0204-night-aesthetic.webp"],
          [0, "0205-soft-aesthetic.webp"],[1, "0206-coquette-pink.webp"],[2, "0207-dark-aesthetic.webp"],[3, "0208-anime-girl.webp"],[4, "0209-cute-cat.webp"],[5, "0210-plush-cute.webp"],
          [6, "0211-mirror-selfie.webp"],[7, "0212-cherry-blossom.webp"],[8, "0213-y2k-grunge.webp"],[9, "0214-fairy-angel.webp"],[10, "0215-kawaii-cute.webp"],[11, "0216-night-aesthetic.webp"],
          [0, "0217-soft-aesthetic.webp"],[1, "0218-coquette-pink.webp"],[2, "0219-dark-aesthetic.webp"],[3, "0220-anime-girl.webp"],[4, "0221-cute-cat.webp"],[5, "0222-plush-cute.webp"],
          [6, "0223-mirror-selfie.webp"],[7, "0224-cherry-blossom.webp"],[8, "0225-y2k-grunge.webp"],[9, "0226-fairy-angel.webp"],[10, "0227-kawaii-cute.webp"],[11, "0228-night-aesthetic.webp"],
          [0, "0229-soft-aesthetic.webp"],[1, "0230-coquette-pink.webp"],[2, "0231-dark-aesthetic.webp"],[3, "0232-anime-girl.webp"],[4, "0233-cute-cat.webp"],[5, "0234-plush-cute.webp"],
          [6, "0235-mirror-selfie.webp"],[7, "0236-cherry-blossom.webp"],[8, "0237-y2k-grunge.webp"],[9, "0238-fairy-angel.webp"],[10, "0239-kawaii-cute.webp"],[11, "0240-night-aesthetic.webp"],
          [0, "0241-soft-aesthetic.webp"],[1, "0242-coquette-pink.webp"],[2, "0243-dark-aesthetic.webp"],[3, "0244-anime-girl.webp"],[4, "0245-cute-cat.webp"],[5, "0246-plush-cute.webp"],
          [6, "0247-mirror-selfie.webp"],[7, "0248-cherry-blossom.webp"],[8, "0249-y2k-grunge.webp"],[9, "0250-fairy-angel.webp"],[10, "0251-kawaii-cute.webp"],[11, "0252-night-aesthetic.webp"],
          [0, "0253-soft-aesthetic.webp"],[1, "0254-coquette-pink.webp"],[2, "0255-dark-aesthetic.webp"],[3, "0256-anime-girl.webp"],[4, "0257-cute-cat.webp"],[5, "0258-plush-cute.webp"],
          [6, "0259-mirror-selfie.webp"],[7, "0260-cherry-blossom.webp"],[8, "0261-y2k-grunge.webp"],[9, "0262-fairy-angel.webp"],[10, "0263-kawaii-cute.webp"],[11, "0264-night-aesthetic.webp"],
          [0, "0265-soft-aesthetic.webp"],[1, "0266-coquette-pink.webp"],[2, "0267-dark-aesthetic.webp"],[3, "0268-anime-girl.webp"],[4, "0269-cute-cat.webp"],[5, "0270-plush-cute.webp"],
          [6, "0271-mirror-selfie.webp"],[7, "0272-cherry-blossom.webp"],[8, "0273-y2k-grunge.webp"],[9, "0274-fairy-angel.webp"],[10, "0275-kawaii-cute.webp"],[11, "0276-night-aesthetic.webp"],
          [0, "0277-soft-aesthetic.webp"],[1, "0278-coquette-pink.webp"],[2, "0279-dark-aesthetic.webp"],[3, "0280-anime-girl.webp"],[4, "0281-cute-cat.webp"],[5, "0282-plush-cute.webp"],
          [6, "0283-mirror-selfie.webp"],[7, "0284-cherry-blossom.webp"],[8, "0285-y2k-grunge.webp"],[9, "0286-fairy-angel.webp"],[10, "0287-kawaii-cute.webp"],[11, "0288-night-aesthetic.webp"],
          [0, "0289-soft-aesthetic.webp"],[1, "0290-coquette-pink.webp"],[2, "0291-dark-aesthetic.webp"],[3, "0292-anime-girl.webp"],[4, "0293-cute-cat.webp"],[5, "0294-plush-cute.webp"],
          [6, "0295-mirror-selfie.webp"],[7, "0296-cherry-blossom.webp"],[8, "0297-y2k-grunge.webp"],[9, "0298-fairy-angel.webp"],[10, "0299-kawaii-cute.webp"],[11, "0300-night-aesthetic.webp"],
          [0, "0301-soft-aesthetic.webp"],[1, "0302-coquette-pink.webp"],[2, "0303-dark-aesthetic.webp"],[3, "0304-anime-girl.webp"],[4, "0305-cute-cat.webp"],[5, "0306-plush-cute.webp"],
          [6, "0307-mirror-selfie.webp"],[7, "0308-cherry-blossom.webp"],[8, "0309-y2k-grunge.webp"],[9, "0310-fairy-angel.webp"],[10, "0311-kawaii-cute.webp"],[11, "0312-night-aesthetic.webp"],
          [0, "0313-soft-aesthetic.webp"],[1, "0314-coquette-pink.webp"],[2, "0315-dark-aesthetic.webp"],[3, "0316-anime-girl.webp"],[4, "0317-cute-cat.webp"],[5, "0318-plush-cute.webp"],
          [6, "0319-mirror-selfie.webp"],[7, "0320-cherry-blossom.webp"],[8, "0321-y2k-grunge.webp"],[9, "0322-fairy-angel.webp"],[10, "0323-kawaii-cute.webp"],[11, "0324-night-aesthetic.webp"],
          [0, "0325-soft-aesthetic.webp"],[1, "0326-coquette-pink.webp"],[2, "0327-dark-aesthetic.webp"],[3, "0328-anime-girl.webp"],[4, "0329-cute-cat.webp"],[5, "0330-plush-cute.webp"],
          [6, "0331-mirror-selfie.webp"],[7, "0332-cherry-blossom.webp"],[8, "0333-y2k-grunge.webp"],[9, "0334-fairy-angel.webp"],[10, "0335-kawaii-cute.webp"],[11, "0336-night-aesthetic.webp"],
          [0, "0337-soft-aesthetic.webp"],[1, "0338-coquette-pink.webp"],[2, "0339-dark-aesthetic.webp"],[3, "0340-anime-girl.webp"],[4, "0341-cute-cat.webp"],[5, "0342-plush-cute.webp"],
          [6, "0343-mirror-selfie.webp"],[7, "0344-cherry-blossom.webp"],[8, "0345-y2k-grunge.webp"],[9, "0346-fairy-angel.webp"],[10, "0347-kawaii-cute.webp"],[11, "0348-night-aesthetic.webp"],
          [0, "0349-soft-aesthetic.webp"],[1, "0350-coquette-pink.webp"],[2, "0351-dark-aesthetic.webp"],[3, "0352-anime-girl.webp"],[4, "0353-cute-cat.webp"],[5, "0354-plush-cute.webp"],
          [6, "0355-mirror-selfie.webp"],[7, "0356-cherry-blossom.webp"],[8, "0357-y2k-grunge.webp"],[9, "0358-fairy-angel.webp"],[10, "0359-kawaii-cute.webp"],[11, "0360-night-aesthetic.webp"],
          [0, "0361-soft-aesthetic.webp"],[1, "0362-coquette-pink.webp"],[2, "0363-dark-aesthetic.webp"],[3, "0364-anime-girl.webp"],[4, "0365-cute-cat.webp"],[5, "0366-plush-cute.webp"],
          [6, "0367-mirror-selfie.webp"],[7, "0368-cherry-blossom.webp"],[8, "0369-y2k-grunge.webp"],[9, "0370-fairy-angel.webp"],[10, "0371-kawaii-cute.webp"],[11, "0372-night-aesthetic.webp"],
          [0, "0373-soft-aesthetic.webp"],[1, "0374-coquette-pink.webp"],[2, "0375-dark-aesthetic.webp"],[3, "0376-anime-girl.webp"],[4, "0377-cute-cat.webp"],[5, "0378-plush-cute.webp"],
          [6, "0379-mirror-selfie.webp"],[7, "0380-cherry-blossom.webp"],[8, "0381-y2k-grunge.webp"],[9, "0382-fairy-angel.webp"],[10, "0383-kawaii-cute.webp"],[11, "0384-night-aesthetic.webp"],
          [0, "0385-soft-aesthetic.webp"],[1, "0386-coquette-pink.webp"],[2, "0387-dark-aesthetic.webp"],[3, "0388-anime-girl.webp"],[4, "0389-cute-cat.webp"],[5, "0390-plush-cute.webp"],
          [6, "0391-mirror-selfie.webp"],[7, "0392-cherry-blossom.webp"],[8, "0393-y2k-grunge.webp"],[9, "0394-fairy-angel.webp"],[10, "0395-kawaii-cute.webp"],[11, "0396-night-aesthetic.webp"],
          [0, "0397-soft-aesthetic.webp"],[1, "0398-coquette-pink.webp"],[2, "0399-dark-aesthetic.webp"],[3, "0400-anime-girl.webp"],[4, "0401-cute-cat.webp"],[5, "0402-plush-cute.webp"],
          [6, "0403-mirror-selfie.webp"],[7, "0404-cherry-blossom.webp"],[8, "0405-y2k-grunge.webp"],[9, "0406-fairy-angel.webp"],[10, "0407-kawaii-cute.webp"],[11, "0408-night-aesthetic.webp"],
          [0, "0409-soft-aesthetic.webp"],[1, "0410-coquette-pink.webp"],[2, "0411-dark-aesthetic.webp"],[3, "0412-anime-girl.webp"],[4, "0413-cute-cat.webp"],[5, "0414-plush-cute.webp"],
          [6, "0415-mirror-selfie.webp"],[7, "0416-cherry-blossom.webp"],[8, "0417-y2k-grunge.webp"],[9, "0418-fairy-angel.webp"],[10, "0419-kawaii-cute.webp"],[11, "0420-night-aesthetic.webp"],
          [0, "0421-soft-aesthetic.webp"],[1, "0422-coquette-pink.webp"],[2, "0423-dark-aesthetic.webp"],[3, "0424-anime-girl.webp"],[4, "0425-cute-cat.webp"],[5, "0426-plush-cute.webp"],
          [6, "0427-mirror-selfie.webp"],[7, "0428-cherry-blossom.webp"],[8, "0429-y2k-grunge.webp"],[9, "0430-fairy-angel.webp"],[10, "0431-kawaii-cute.webp"],[11, "0432-night-aesthetic.webp"],
          [0, "0433-soft-aesthetic.webp"],[1, "0434-coquette-pink.webp"],[2, "0435-dark-aesthetic.webp"],[3, "0436-anime-girl.webp"],[4, "0437-cute-cat.webp"],[5, "0438-plush-cute.webp"],
          [6, "0439-mirror-selfie.webp"],[7, "0440-cherry-blossom.webp"],[8, "0441-y2k-grunge.webp"],[9, "0442-fairy-angel.webp"],[10, "0443-kawaii-cute.webp"],[11, "0444-night-aesthetic.webp"],
          [0, "0445-soft-aesthetic.webp"],[1, "0446-coquette-pink.webp"],[2, "0447-dark-aesthetic.webp"],[3, "0448-anime-girl.webp"],[4, "0449-cute-cat.webp"],[5, "0450-plush-cute.webp"],
          [6, "0451-mirror-selfie.webp"],[7, "0452-cherry-blossom.webp"],[8, "0453-y2k-grunge.webp"],[9, "0454-fairy-angel.webp"],[10, "0455-kawaii-cute.webp"],[11, "0456-night-aesthetic.webp"],
          [0, "0457-soft-aesthetic.webp"],[1, "0458-coquette-pink.webp"],[2, "0459-dark-aesthetic.webp"],[3, "0460-anime-girl.webp"],[4, "0461-cute-cat.webp"],[5, "0462-plush-cute.webp"],
          [6, "0463-mirror-selfie.webp"],[7, "0464-cherry-blossom.webp"],[8, "0465-y2k-grunge.webp"],[9, "0466-fairy-angel.webp"],[10, "0467-kawaii-cute.webp"],[11, "0468-night-aesthetic.webp"],
          [0, "0469-soft-aesthetic.webp"],[1, "0470-coquette-pink.webp"],[2, "0471-dark-aesthetic.webp"],[3, "0472-anime-girl.webp"],[4, "0473-cute-cat.webp"],[5, "0474-plush-cute.webp"],
          [6, "0475-mirror-selfie.webp"],[7, "0476-cherry-blossom.webp"],[8, "0477-y2k-grunge.webp"],[9, "0478-fairy-angel.webp"],[10, "0479-kawaii-cute.webp"],[11, "0480-night-aesthetic.webp"],
          [0, "0481-soft-aesthetic.webp"],[1, "0482-coquette-pink.webp"],[2, "0483-dark-aesthetic.webp"],[3, "0484-anime-girl.webp"],[4, "0485-cute-cat.webp"],[5, "0486-plush-cute.webp"],
          [6, "0487-mirror-selfie.webp"],[7, "0488-cherry-blossom.webp"],[8, "0489-y2k-grunge.webp"],[9, "0490-fairy-angel.webp"],[10, "0491-kawaii-cute.webp"],[11, "0492-night-aesthetic.webp"],
          [0, "0493-soft-aesthetic.webp"],[1, "0494-coquette-pink.webp"],[2, "0495-dark-aesthetic.webp"],[3, "0496-anime-girl.webp"],[4, "0497-cute-cat.webp"],[5, "0498-plush-cute.webp"],
          [6, "0499-mirror-selfie.webp"],[7, "0500-cherry-blossom.webp"],[8, "0501-y2k-grunge.webp"],[9, "0502-fairy-angel.webp"],[10, "0503-kawaii-cute.webp"],[11, "0504-night-aesthetic.webp"],
          [0, "0505-soft-aesthetic.webp"],[1, "0506-coquette-pink.webp"],[2, "0507-dark-aesthetic.webp"],[3, "0508-anime-girl.webp"],[4, "0509-cute-cat.webp"],[5, "0510-plush-cute.webp"],
          [6, "0511-mirror-selfie.webp"],[7, "0512-cherry-blossom.webp"],[8, "0513-y2k-grunge.webp"],[9, "0514-fairy-angel.webp"],[10, "0515-kawaii-cute.webp"],[11, "0516-night-aesthetic.webp"],
          [0, "0517-soft-aesthetic.webp"],[1, "0518-coquette-pink.webp"],[2, "0519-dark-aesthetic.webp"],[3, "0520-anime-girl.webp"],[4, "0521-cute-cat.webp"],[5, "0522-plush-cute.webp"],
          [6, "0523-mirror-selfie.webp"],[7, "0524-cherry-blossom.webp"],[8, "0525-y2k-grunge.webp"],[9, "0526-fairy-angel.webp"],[10, "0527-kawaii-cute.webp"],[11, "0528-night-aesthetic.webp"],
          [0, "0529-soft-aesthetic.webp"],[1, "0530-coquette-pink.webp"],[2, "0531-dark-aesthetic.webp"],[3, "0532-anime-girl.webp"],[4, "0533-cute-cat.webp"],[5, "0534-plush-cute.webp"],
          [6, "0535-mirror-selfie.webp"],[7, "0536-cherry-blossom.webp"],[8, "0537-y2k-grunge.webp"],[9, "0538-fairy-angel.webp"],[10, "0539-kawaii-cute.webp"],[11, "0540-night-aesthetic.webp"],
          [0, "0541-soft-aesthetic.webp"],[1, "0542-coquette-pink.webp"],[2, "0543-dark-aesthetic.webp"],[3, "0544-anime-girl.webp"],[4, "0545-cute-cat.webp"],[5, "0546-plush-cute.webp"],
          [6, "0547-mirror-selfie.webp"],[7, "0548-cherry-blossom.webp"],[8, "0549-y2k-grunge.webp"],[9, "0550-fairy-angel.webp"],[10, "0551-kawaii-cute.webp"],[11, "0552-night-aesthetic.webp"],
          [0, "0553-soft-aesthetic.webp"],[1, "0554-coquette-pink.webp"],[2, "0555-dark-aesthetic.webp"],[3, "0556-anime-girl.webp"],[4, "0557-cute-cat.webp"],[5, "0558-plush-cute.webp"],
          [6, "0559-mirror-selfie.webp"],[7, "0560-cherry-blossom.webp"],[8, "0561-y2k-grunge.webp"],[9, "0562-fairy-angel.webp"],[10, "0563-kawaii-cute.webp"],[11, "0564-night-aesthetic.webp"],
          [0, "0565-soft-aesthetic.webp"],[1, "0566-coquette-pink.webp"],[2, "0567-dark-aesthetic.webp"],[3, "0568-anime-girl.webp"],[4, "0569-cute-cat.webp"],[5, "0570-plush-cute.webp"],
          [6, "0571-mirror-selfie.webp"],[7, "0572-cherry-blossom.webp"],[8, "0573-y2k-grunge.webp"],[9, "0574-fairy-angel.webp"],[10, "0575-kawaii-cute.webp"],[11, "0576-night-aesthetic.webp"],
          [0, "0577-soft-aesthetic.webp"],[1, "0578-coquette-pink.webp"],[2, "0579-dark-aesthetic.webp"],[3, "0580-anime-girl.webp"],[4, "0581-cute-cat.webp"],[5, "0582-plush-cute.webp"],
          [6, "0583-mirror-selfie.webp"],[7, "0584-cherry-blossom.webp"],[8, "0585-y2k-grunge.webp"],[9, "0586-fairy-angel.webp"],[10, "0587-kawaii-cute.webp"],[11, "0588-night-aesthetic.webp"],
          [0, "0589-soft-aesthetic.webp"],[1, "0590-coquette-pink.webp"],[2, "0591-dark-aesthetic.webp"],[3, "0592-anime-girl.webp"],[4, "0593-cute-cat.webp"],[5, "0594-plush-cute.webp"],
          [6, "0595-mirror-selfie.webp"],[7, "0596-cherry-blossom.webp"],[8, "0597-y2k-grunge.webp"],[9, "0598-fairy-angel.webp"],[10, "0599-kawaii-cute.webp"],[11, "0600-night-aesthetic.webp"],
          [0, "0601-soft-aesthetic.webp"],[1, "0602-coquette-pink.webp"],[2, "0603-dark-aesthetic.webp"],[3, "0604-anime-girl.webp"],[4, "0605-cute-cat.webp"],[5, "0606-plush-cute.webp"],
          [6, "0607-mirror-selfie.webp"],[7, "0608-cherry-blossom.webp"],[8, "0609-y2k-grunge.webp"],[9, "0610-fairy-angel.webp"],[10, "0611-kawaii-cute.webp"],[11, "0612-night-aesthetic.webp"],
          [0, "0613-soft-aesthetic.webp"],[1, "0614-coquette-pink.webp"],[2, "0615-dark-aesthetic.webp"],[3, "0616-anime-girl.webp"],[4, "0617-cute-cat.webp"],[5, "0618-plush-cute.webp"],
          [6, "0619-mirror-selfie.webp"],[7, "0620-cherry-blossom.webp"],[8, "0621-y2k-grunge.webp"],[9, "0622-fairy-angel.webp"],[10, "0623-kawaii-cute.webp"],[11, "0624-night-aesthetic.webp"],
          [0, "0625-soft-aesthetic.webp"],[1, "0626-coquette-pink.webp"],[2, "0627-dark-aesthetic.webp"],[3, "0628-anime-girl.webp"],[4, "0629-cute-cat.webp"],[5, "0630-plush-cute.webp"],
          [6, "0631-mirror-selfie.webp"],[7, "0632-cherry-blossom.webp"],[8, "0633-y2k-grunge.webp"],[9, "0634-fairy-angel.webp"],[10, "0635-kawaii-cute.webp"],[11, "0636-night-aesthetic.webp"],
          [0, "0637-soft-aesthetic.webp"],[1, "0638-coquette-pink.webp"],[2, "0639-dark-aesthetic.webp"],[3, "0640-anime-girl.webp"],[4, "0641-cute-cat.webp"],[5, "0642-plush-cute.webp"],
          [6, "0643-mirror-selfie.webp"],[7, "0644-cherry-blossom.webp"],[8, "0645-y2k-grunge.webp"],[9, "0646-fairy-angel.webp"],[10, "0647-kawaii-cute.webp"],[11, "0648-night-aesthetic.webp"],
          [0, "0649-soft-aesthetic.webp"],[1, "0650-coquette-pink.webp"],[2, "0651-dark-aesthetic.webp"],[3, "0652-anime-girl.webp"],[4, "0653-cute-cat.webp"],[5, "0654-plush-cute.webp"],
          [6, "0655-mirror-selfie.webp"],[7, "0656-cherry-blossom.webp"],[8, "0657-y2k-grunge.webp"],[9, "0658-fairy-angel.webp"],[10, "0659-kawaii-cute.webp"],[11, "0660-night-aesthetic.webp"],
          [0, "0661-soft-aesthetic.webp"],[1, "0662-coquette-pink.webp"],[2, "0663-dark-aesthetic.webp"],[3, "0664-anime-girl.webp"],[4, "0665-cute-cat.webp"],[5, "0666-plush-cute.webp"],
          [6, "0667-mirror-selfie.webp"],[7, "0668-cherry-blossom.webp"],[8, "0669-y2k-grunge.webp"],[9, "0670-fairy-angel.webp"],[10, "0671-kawaii-cute.webp"],[11, "0672-night-aesthetic.webp"],
          [0, "0673-soft-aesthetic.webp"],[1, "0674-coquette-pink.webp"],[2, "0675-dark-aesthetic.webp"],[3, "0676-anime-girl.webp"],[4, "0677-cute-cat.webp"],[5, "0678-plush-cute.webp"],
          [6, "0679-mirror-selfie.webp"],[7, "0680-cherry-blossom.webp"],[8, "0681-y2k-grunge.webp"],[9, "0682-fairy-angel.webp"],[10, "0683-kawaii-cute.webp"],[11, "0684-night-aesthetic.webp"],
          [0, "0685-soft-aesthetic.webp"],[1, "0686-coquette-pink.webp"],[2, "0687-dark-aesthetic.webp"],[3, "0688-anime-girl.webp"],[4, "0689-cute-cat.webp"],[5, "0690-plush-cute.webp"],
          [6, "0691-mirror-selfie.webp"],[7, "0692-cherry-blossom.webp"],[8, "0693-y2k-grunge.webp"],[9, "0694-fairy-angel.webp"],[10, "0695-kawaii-cute.webp"],[11, "0696-night-aesthetic.webp"],
          [0, "0697-soft-aesthetic.webp"],[1, "0698-coquette-pink.webp"],[2, "0699-dark-aesthetic.webp"],[3, "0700-anime-girl.webp"],[4, "0701-cute-cat.webp"],[5, "0702-plush-cute.webp"],
          [6, "0703-mirror-selfie.webp"],[7, "0704-cherry-blossom.webp"],[8, "0705-y2k-grunge.webp"],[9, "0706-fairy-angel.webp"],[10, "0707-kawaii-cute.webp"],[11, "0708-night-aesthetic.webp"],
          [0, "0709-soft-aesthetic.webp"],[1, "0710-coquette-pink.webp"],[2, "0711-dark-aesthetic.webp"],[3, "0712-anime-girl.webp"],[4, "0713-cute-cat.webp"],[5, "0714-plush-cute.webp"],
          [6, "0715-mirror-selfie.webp"],[7, "0716-cherry-blossom.webp"],[8, "0717-y2k-grunge.webp"],[9, "0718-fairy-angel.webp"],[10, "0719-kawaii-cute.webp"],[11, "0720-night-aesthetic.webp"],
          [0, "0721-soft-aesthetic.webp"],[1, "0722-coquette-pink.webp"],[2, "0723-dark-aesthetic.webp"],[3, "0724-anime-girl.webp"],[4, "0725-cute-cat.webp"],[5, "0726-plush-cute.webp"],
          [6, "0727-mirror-selfie.webp"],[7, "0728-cherry-blossom.webp"],[8, "0729-y2k-grunge.webp"],[9, "0730-fairy-angel.webp"],[10, "0731-kawaii-cute.webp"],[11, "0732-night-aesthetic.webp"],
          [0, "0733-soft-aesthetic.webp"],[1, "0734-coquette-pink.webp"],[2, "0735-dark-aesthetic.webp"],[3, "0736-anime-girl.webp"],[4, "0737-cute-cat.webp"],[5, "0738-plush-cute.webp"],
          [6, "0739-mirror-selfie.webp"],[7, "0740-cherry-blossom.webp"],[8, "0741-y2k-grunge.webp"],[9, "0742-fairy-angel.webp"],[10, "0743-kawaii-cute.webp"],[11, "0744-night-aesthetic.webp"],
          [0, "0745-soft-aesthetic.webp"],[1, "0746-coquette-pink.webp"],[2, "0747-dark-aesthetic.webp"],[3, "0748-anime-girl.webp"],[4, "0749-cute-cat.webp"],[5, "0750-plush-cute.webp"],
          [6, "0751-mirror-selfie.webp"],[7, "0752-cherry-blossom.webp"],[8, "0753-y2k-grunge.webp"],[9, "0754-fairy-angel.webp"],[10, "0755-kawaii-cute.webp"],[11, "0756-night-aesthetic.webp"],
          [0, "0757-soft-aesthetic.webp"],[1, "0758-coquette-pink.webp"],[2, "0759-dark-aesthetic.webp"],[3, "0760-anime-girl.webp"],[4, "0761-cute-cat.webp"],[5, "0762-plush-cute.webp"],
          [6, "0763-mirror-selfie.webp"],[7, "0764-cherry-blossom.webp"],[8, "0765-y2k-grunge.webp"],[9, "0766-fairy-angel.webp"],[10, "0767-kawaii-cute.webp"],[11, "0768-night-aesthetic.webp"],
          [0, "0769-soft-aesthetic.webp"],[1, "0770-coquette-pink.webp"],[2, "0771-dark-aesthetic.webp"],[3, "0772-anime-girl.webp"],[4, "0773-cute-cat.webp"],[5, "0774-plush-cute.webp"],
          [6, "0775-mirror-selfie.webp"],[7, "0776-cherry-blossom.webp"],[8, "0777-y2k-grunge.webp"],[9, "0778-fairy-angel.webp"],[10, "0779-kawaii-cute.webp"],[11, "0780-night-aesthetic.webp"],
          [0, "0781-soft-aesthetic.webp"],[1, "0782-coquette-pink.webp"],[2, "0783-dark-aesthetic.webp"],[3, "0784-anime-girl.webp"],[4, "0785-cute-cat.webp"],[5, "0786-plush-cute.webp"],
          [6, "0787-mirror-selfie.webp"],[7, "0788-cherry-blossom.webp"],[8, "0789-y2k-grunge.webp"],[9, "0790-fairy-angel.webp"],[10, "0791-kawaii-cute.webp"],[11, "0792-night-aesthetic.webp"],
          [0, "0793-soft-aesthetic.webp"],[1, "0794-coquette-pink.webp"],[2, "0795-dark-aesthetic.webp"],[3, "0796-anime-girl.webp"],[4, "0797-cute-cat.webp"],[5, "0798-plush-cute.webp"],
          [6, "0799-mirror-selfie.webp"],[7, "0800-cherry-blossom.webp"],[8, "0801-y2k-grunge.webp"],[9, "0802-fairy-angel.webp"],[10, "0803-kawaii-cute.webp"],[11, "0804-night-aesthetic.webp"],
          [0, "0805-soft-aesthetic.webp"],[1, "0806-coquette-pink.webp"],[2, "0807-dark-aesthetic.webp"],[3, "0808-anime-girl.webp"],[4, "0809-cute-cat.webp"],[5, "0810-plush-cute.webp"],
          [6, "0811-mirror-selfie.webp"],[7, "0812-cherry-blossom.webp"],[8, "0813-y2k-grunge.webp"],[9, "0814-fairy-angel.webp"],[10, "0815-kawaii-cute.webp"],[11, "0816-night-aesthetic.webp"],
          [0, "0817-soft-aesthetic.webp"],[1, "0818-coquette-pink.webp"],[2, "0819-dark-aesthetic.webp"],[3, "0820-anime-girl.webp"],[4, "0821-cute-cat.webp"],[5, "0822-plush-cute.webp"],
          [6, "0823-mirror-selfie.webp"],[7, "0824-cherry-blossom.webp"],[8, "0825-y2k-grunge.webp"],[9, "0826-fairy-angel.webp"],[10, "0827-kawaii-cute.webp"],[11, "0828-night-aesthetic.webp"],
          [0, "0829-soft-aesthetic.webp"],[1, "0830-coquette-pink.webp"],[2, "0831-dark-aesthetic.webp"],[3, "0832-anime-girl.webp"],[4, "0833-cute-cat.webp"],[5, "0834-plush-cute.webp"],
          [6, "0835-mirror-selfie.webp"],[7, "0836-cherry-blossom.webp"],[8, "0837-y2k-grunge.webp"],[9, "0838-fairy-angel.webp"],[10, "0839-kawaii-cute.webp"],[11, "0840-night-aesthetic.webp"],
          [0, "0841-soft-aesthetic.webp"],[1, "0842-coquette-pink.webp"],[2, "0843-dark-aesthetic.webp"],[3, "0844-anime-girl.webp"],[4, "0845-cute-cat.webp"],[5, "0846-plush-cute.webp"],
          [6, "0847-mirror-selfie.webp"],[7, "0848-cherry-blossom.webp"],[8, "0849-y2k-grunge.webp"],[9, "0850-fairy-angel.webp"],[10, "0851-kawaii-cute.webp"],[11, "0852-night-aesthetic.webp"],
          [0, "0853-soft-aesthetic.webp"],[1, "0854-coquette-pink.webp"],[2, "0855-dark-aesthetic.webp"],[3, "0856-anime-girl.webp"],[4, "0857-cute-cat.webp"],[5, "0858-plush-cute.webp"],
          [6, "0859-mirror-selfie.webp"],[7, "0860-cherry-blossom.webp"],[8, "0861-y2k-grunge.webp"],[9, "0862-fairy-angel.webp"],[10, "0863-kawaii-cute.webp"],[11, "0864-night-aesthetic.webp"],
          [0, "0865-soft-aesthetic.webp"],[1, "0866-coquette-pink.webp"],[2, "0867-dark-aesthetic.webp"],[3, "0868-anime-girl.webp"],[4, "0869-cute-cat.webp"],[7, "0870-cherry-blossom.webp"],
          [8, "0871-y2k-grunge.webp"],[9, "0872-fairy-angel.webp"],[10, "0873-kawaii-cute.webp"],[11, "0874-night-aesthetic.webp"],[0, "0875-soft-aesthetic.webp"],[1, "0876-coquette-pink.webp"],
          [2, "0877-dark-aesthetic.webp"],[3, "0878-anime-girl.webp"],[4, "0879-cute-cat.webp"],[7, "0880-cherry-blossom.webp"],[8, "0881-y2k-grunge.webp"],[9, "0882-fairy-angel.webp"],
          [10, "0883-kawaii-cute.webp"],[11, "0884-night-aesthetic.webp"],[0, "0885-soft-aesthetic.webp"],[1, "0886-coquette-pink.webp"],[2, "0887-dark-aesthetic.webp"],[3, "0888-anime-girl.webp"],
          [4, "0889-cute-cat.webp"],[7, "0890-cherry-blossom.webp"],[8, "0891-y2k-grunge.webp"],[9, "0892-fairy-angel.webp"],[10, "0893-kawaii-cute.webp"],[11, "0894-night-aesthetic.webp"],
          [0, "0895-soft-aesthetic.webp"],[1, "0896-coquette-pink.webp"],[2, "0897-dark-aesthetic.webp"],[3, "0898-anime-girl.webp"],[4, "0899-cute-cat.webp"],[7, "0900-cherry-blossom.webp"],
          [8, "0901-y2k-grunge.webp"],[9, "0902-fairy-angel.webp"],[10, "0903-kawaii-cute.webp"],[11, "0904-night-aesthetic.webp"],[0, "0905-soft-aesthetic.webp"],[1, "0906-coquette-pink.webp"],
          [2, "0907-dark-aesthetic.webp"],[3, "0908-anime-girl.webp"],[4, "0909-cute-cat.webp"],[7, "0910-cherry-blossom.webp"],[8, "0911-y2k-grunge.webp"],[9, "0912-fairy-angel.webp"],
          [10, "0913-kawaii-cute.webp"],[11, "0914-night-aesthetic.webp"],[0, "0915-soft-aesthetic.webp"],[1, "0916-coquette-pink.webp"],[2, "0917-dark-aesthetic.webp"],[3, "0918-anime-girl.webp"],
          [4, "0919-cute-cat.webp"],[7, "0920-cherry-blossom.webp"],[8, "0921-y2k-grunge.webp"],[9, "0922-fairy-angel.webp"],[10, "0923-kawaii-cute.webp"],[11, "0924-night-aesthetic.webp"],
          [0, "0925-soft-aesthetic.webp"],[1, "0926-coquette-pink.webp"],[2, "0927-dark-aesthetic.webp"],[3, "0928-anime-girl.webp"],[4, "0929-cute-cat.webp"],[7, "0930-cherry-blossom.webp"],
          [8, "0931-y2k-grunge.webp"],[9, "0932-fairy-angel.webp"],[10, "0933-kawaii-cute.webp"],[11, "0934-night-aesthetic.webp"],[0, "0935-soft-aesthetic.webp"],[1, "0936-coquette-pink.webp"],
          [2, "0937-dark-aesthetic.webp"],[3, "0938-anime-girl.webp"],[4, "0939-cute-cat.webp"],[7, "0940-cherry-blossom.webp"],[8, "0941-y2k-grunge.webp"],[9, "0942-fairy-angel.webp"],
          [10, "0943-kawaii-cute.webp"],[11, "0944-night-aesthetic.webp"],[0, "0945-soft-aesthetic.webp"],[1, "0946-coquette-pink.webp"],[2, "0947-dark-aesthetic.webp"],[3, "0948-anime-girl.webp"],
          [4, "0949-cute-cat.webp"],[7, "0950-cherry-blossom.webp"],[8, "0951-y2k-grunge.webp"],[9, "0952-fairy-angel.webp"],[10, "0953-kawaii-cute.webp"],[11, "0954-night-aesthetic.webp"],
          [0, "0955-soft-aesthetic.webp"],[1, "0956-coquette-pink.webp"],[2, "0957-dark-aesthetic.webp"],[3, "0958-anime-girl.webp"],[4, "0959-cute-cat.webp"],[7, "0960-cherry-blossom.webp"],
          [8, "0961-y2k-grunge.webp"],[9, "0962-fairy-angel.webp"],[10, "0963-kawaii-cute.webp"],[11, "0964-night-aesthetic.webp"],[0, "0965-soft-aesthetic.webp"],[1, "0966-coquette-pink.webp"],
          [2, "0967-dark-aesthetic.webp"],[3, "0968-anime-girl.webp"],[4, "0969-cute-cat.webp"],[7, "0970-cherry-blossom.webp"],[8, "0971-y2k-grunge.webp"],[9, "0972-fairy-angel.webp"],
          [10, "0973-kawaii-cute.webp"],[11, "0974-night-aesthetic.webp"],[0, "0975-soft-aesthetic.webp"],[1, "0976-coquette-pink.webp"],[2, "0977-dark-aesthetic.webp"],[3, "0978-anime-girl.webp"],
          [4, "0979-cute-cat.webp"],[7, "0980-cherry-blossom.webp"],[8, "0981-y2k-grunge.webp"],[9, "0982-fairy-angel.webp"],[10, "0983-kawaii-cute.webp"],[11, "0984-night-aesthetic.webp"],
          [0, "0985-soft-aesthetic.webp"],[1, "0986-coquette-pink.webp"],[2, "0987-dark-aesthetic.webp"],[3, "0988-anime-girl.webp"],[4, "0989-cute-cat.webp"],[7, "0990-cherry-blossom.webp"],
          [8, "0991-y2k-grunge.webp"],[9, "0992-fairy-angel.webp"],[10, "0993-kawaii-cute.webp"],[11, "0994-night-aesthetic.webp"],[0, "0995-soft-aesthetic.webp"],[1, "0996-coquette-pink.webp"],
          [2, "0997-dark-aesthetic.webp"],[3, "0998-anime-girl.webp"],[4, "0999-cute-cat.webp"],[7, "1000-cherry-blossom.webp"],[8, "1001-y2k-grunge.webp"],[9, "1002-fairy-angel.webp"],
          [10, "1003-kawaii-cute.webp"],[11, "1004-night-aesthetic.webp"],[0, "1005-soft-aesthetic.webp"],[1, "1006-coquette-pink.webp"],[2, "1007-dark-aesthetic.webp"],[3, "1008-anime-girl.webp"],
          [4, "1009-cute-cat.webp"],[7, "1010-cherry-blossom.webp"],[8, "1011-y2k-grunge.webp"],[9, "1012-fairy-angel.webp"],[10, "1013-kawaii-cute.webp"],[11, "1014-night-aesthetic.webp"],
          [0, "1015-soft-aesthetic.webp"],[1, "1016-coquette-pink.webp"],[2, "1017-dark-aesthetic.webp"],[3, "1018-anime-girl.webp"],[4, "1019-cute-cat.webp"],[7, "1020-cherry-blossom.webp"],
          [8, "1021-y2k-grunge.webp"],[9, "1022-fairy-angel.webp"],[10, "1023-kawaii-cute.webp"],[11, "1024-night-aesthetic.webp"]
        ];
        var WHISPERS = WHISPER_DATA.map(function (d) {
          var cat = WHISPER_CATS[d[0]];
          return {
            id: d[1],
            name: cat[0],
            kw: cat[1],
            src: (window.WHISPER_ASSET_BASE||"") + "whisper/" + d[1],
            full: (window.WHISPER_ASSET_BASE||"") + "whisper-full/" + d[1]
          };
        });

        function switchReadyTab(showWhisper) {
          tabBackgrounds.classList.toggle("active", !showWhisper);
          tabWhisper.classList.toggle("active", showWhisper);
          tabBackgrounds.setAttribute("aria-selected", String(!showWhisper));
          tabWhisper.setAttribute("aria-selected", String(showWhisper));
          bgPanel.hidden = showWhisper;
          whisperPanel.hidden = !showWhisper;
          readyHint.textContent = showWhisper
            ? "Tap a whisper image to use it \u2014 then add your text. Search pink, anime, cat, dark\u2026"
            : "Tap a background to use it \u2014 no upload needed. Search or show more.";
        }
        tabBackgrounds.addEventListener("click", function () { switchReadyTab(false); });
        tabWhisper.addEventListener("click", function () { switchReadyTab(true); });

        /* Thumbnails load lazily as they scroll into the grid. */
        var whisperObserver = ("IntersectionObserver" in window)
          ? new IntersectionObserver(function (entries) {
              entries.forEach(function (en) {
                if (en.isIntersecting && en.target.dataset.src) {
                  en.target.src = en.target.dataset.src;
                  delete en.target.dataset.src;
                  whisperObserver.unobserve(en.target);
                }
              });
            }, { root: whisperGrid, rootMargin: "240px" })
          : null;

        var whisperShown = 60;
        function renderWhispers() {
          var tokens = whisperSearch.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
          var list = tokens.length
            ? WHISPERS.filter(function (w) {
                var hay = (w.name + " " + w.kw).toLowerCase();
                return tokens.every(function (t) { return hay.indexOf(t) !== -1; });
              })
            : WHISPERS;

          if (whisperObserver) whisperObserver.disconnect();
          whisperGrid.innerHTML = "";
          if (list.length === 0) {
            whisperStatus.textContent = "No whisper images match \u201C" + whisperSearch.value.trim() + "\u201D \u2014 try pink, anime, cat, dark\u2026";
            whisperStatus.hidden = false;
          } else {
            whisperStatus.hidden = true;
          }

          list.slice(0, whisperShown).forEach(function (w) {
            var btn = document.createElement("button");
            btn.type = "button";
            btn.className = "whisper-thumb" + (w.id === selectedWhisperId ? " selected" : "");
            btn.title = w.name;
            btn.setAttribute("aria-label", "Use whisper image: " + w.name);
            btn.setAttribute("aria-pressed", String(w.id === selectedWhisperId));
            var thumb = document.createElement("img");
            thumb.alt = w.name;
            thumb.loading = "lazy";
            thumb.decoding = "async";
            if (whisperObserver) {
              thumb.dataset.src = w.src;
              whisperObserver.observe(thumb);
            } else {
              thumb.src = w.src;
            }
            var label = document.createElement("span");
            label.className = "whisper-name";
            label.textContent = w.name;
            btn.appendChild(thumb);
            btn.appendChild(label);
            btn.addEventListener("click", function () { pickWhisper(w, btn); });
            whisperGrid.appendChild(btn);
          });
          whisperMore.hidden = whisperShown >= list.length;
          whisperMore.textContent = "Show more";
        }
        whisperSearch.addEventListener("input", function () { whisperShown = 60; renderWhispers(); });
        whisperMore.addEventListener("click", function () { whisperShown += 60; renderWhispers(); });
        renderWhispers();

        /* ---------- collapse / expand the ready-images panel ----------
           Manual only: picking an image never folds the panel, so
           images can still be compared. Tab, search text and grid
           scroll positions are kept while it is folded away. */
        var readyOpen = true;
        var readyAnimToken = 0;
        var savedGridScroll = { bg: 0, whisper: 0 };

        function setReadyToggleLabels() {
          readyToggle.innerHTML = readyOpen
            ? "\u25B2 Hide images"
            : "\u25BC Show images";
          readyToggle.setAttribute("aria-expanded", String(readyOpen));
          readyToggleBottom.setAttribute("aria-expanded", String(readyOpen));
        }

        function setReadyOpen(open, fromBottom) {
          if (open === readyOpen) return;
          readyOpen = open;
          setReadyToggleLabels();
          var token = ++readyAnimToken;
          var reduce = window.matchMedia &&
            window.matchMedia("(prefers-reduced-motion: reduce)").matches;

          if (!open) {
            savedGridScroll.bg = bgGrid.scrollTop;
            savedGridScroll.whisper = whisperGrid.scrollTop;
            if ("inert" in readyCollapse) readyCollapse.inert = true;
            readyCollapse.setAttribute("aria-hidden", "true");
            if (fromBottom) readyToggle.focus({ preventScroll: true });
            if (reduce) {
              readyCollapse.hidden = true;
              readyCollapse.style.height = "";
              return;
            }
            readyCollapse.style.height = readyCollapse.offsetHeight + "px";
            void readyCollapse.offsetHeight; /* reflow before animating */
            readyCollapse.style.height = "0px";
            setTimeout(function () {
              if (token !== readyAnimToken || readyOpen) return;
              readyCollapse.hidden = true;
              readyCollapse.style.height = "";
            }, 380);
          } else {
            readyCollapse.hidden = false;
            if ("inert" in readyCollapse) readyCollapse.inert = false;
            readyCollapse.removeAttribute("aria-hidden");
            function restoreScroll() {
              bgGrid.scrollTop = savedGridScroll.bg;
              whisperGrid.scrollTop = savedGridScroll.whisper;
            }
            if (reduce) {
              readyCollapse.style.height = "";
              restoreScroll();
              return;
            }
            readyCollapse.style.height = "0px";
            void readyCollapse.offsetHeight;
            readyCollapse.style.height = readyCollapse.scrollHeight + "px";
            restoreScroll();
            setTimeout(function () {
              if (token !== readyAnimToken || !readyOpen) return;
              readyCollapse.style.height = "";
              restoreScroll();
            }, 380);
          }
        }
        readyToggle.addEventListener("click", function () { setReadyOpen(!readyOpen, false); });
        readyToggleBottom.addEventListener("click", function () { setReadyOpen(false, true); });
        setReadyToggleLabels();

        function pickWhisper(w, btn) {
          if (btn.disabled) return;
          btn.disabled = true;
          btn.classList.add("loading");
          btn.setAttribute("aria-busy", "true");
          function done() {
            btn.disabled = false;
            btn.classList.remove("loading");
            btn.removeAttribute("aria-busy");
          }
          // Same-origin bundled ~1000px asset: loads offline and the
          // canvas stays clean for Generate / Download.
          var img = new Image();
          img.onload = function () {
            done();
            clearBgSelection();
            selectedWhisperId = w.id;
            btn.classList.add("selected");
            btn.setAttribute("aria-pressed", "true");
            setUploadedImage(img, w.full);
            var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
            preview.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
          };
          img.onerror = function () {
            done();
            showToast("Could not load that image \u2014 try another one.");
          };
          img.src = w.full;
        }

        /* ---------- live options ---------- */
        [textInput, fontSizeInput, alignSelect, fontSelect, sizeSelect, outlineCheck, textColorInput, outlineColorInput]
          .forEach(function (el) {
            el.addEventListener("input", updatePreview);
            el.addEventListener("change", updatePreview);
          });
        window.addEventListener("resize", updatePreview);
        if (window.ResizeObserver) new ResizeObserver(updatePreview).observe(preview);

        /* ---------- drag / zoom image position ---------- */
        zoomRange.addEventListener("input", function () {
          imgZoom = parseFloat(zoomRange.value) || 1;
          clampFocalToPreview();
          updatePreview();
        });
        resetPosBtn.addEventListener("click", function () {
          resetImagePosition();
          updatePreview();
        });

        var dragState = null;
        preview.addEventListener("pointerdown", function (e) {
          if (!uploadedImg || (e.pointerType === "mouse" && e.button !== 0)) return;
          /* Start from the effective (clamped) focal point so a size
             change never leaves a dead zone at the start of a drag. */
          clampFocalToPreview();
          var t = imageTransform(preview.clientWidth, preview.clientHeight);
          dragState = {
            id: e.pointerId, startX: e.clientX, startY: e.clientY,
            startFocalX: focalX, startFocalY: focalY, dw: t.dw, dh: t.dh
          };
          preview.setPointerCapture(e.pointerId);
          preview.classList.add("dragging");
          e.preventDefault();
        });
        preview.addEventListener("pointermove", function (e) {
          if (!dragState || e.pointerId !== dragState.id) return;
          focalX = dragState.startFocalX - (e.clientX - dragState.startX) / dragState.dw;
          focalY = dragState.startFocalY - (e.clientY - dragState.startY) / dragState.dh;
          clampFocalToPreview();
          updatePreview();
        });
        function endDrag(e) {
          if (!dragState || e.pointerId !== dragState.id) return;
          dragState = null;
          preview.classList.remove("dragging");
        }
        preview.addEventListener("pointerup", endDrag);
        preview.addEventListener("pointercancel", endDrag);
        preview.addEventListener("keydown", function (e) {
          if (!uploadedImg) return;
          var step = e.shiftKey ? 0.05 : 0.01;
          if (e.key === "ArrowLeft") focalX += step;
          else if (e.key === "ArrowRight") focalX -= step;
          else if (e.key === "ArrowUp") focalY += step;
          else if (e.key === "ArrowDown") focalY -= step;
          else return;
          e.preventDefault();
          clampFocalToPreview();
          updatePreview();
        });

        /* ---------- canvas rendering ---------- */
        function wrapLines(ctx, text, maxWidth) {
          var lines = [];
          text.split("\n").forEach(function (paragraph) {
            if (paragraph === "") { lines.push(""); return; }
            var words = paragraph.split(/(\s+)/).filter(function (p) { return p !== ""; });
            var line = "";
            function pushWord(word) {
              // Break a single word that is wider than the box, char by char.
              var chunk = "";
              for (var i = 0; i < word.length; i++) {
                if (ctx.measureText(chunk + word[i]).width > maxWidth && chunk !== "") {
                  lines.push(chunk);
                  chunk = word[i];
                } else {
                  chunk += word[i];
                }
              }
              return chunk;
            }
            words.forEach(function (word) {
              var isSpace = /^\s+$/.test(word);
              if (line === "" && isSpace) return;
              var candidate = line + word;
              if (ctx.measureText(candidate).width <= maxWidth) {
                line = candidate;
              } else {
                if (line.trim() !== "") lines.push(line.replace(/\s+$/, ""));
                line = isSpace ? "" : (ctx.measureText(word).width > maxWidth ? pushWord(word) : word);
              }
            });
            lines.push(line.replace(/\s+$/, ""));
          });
          return lines;
        }

        function renderToCanvas() {
          var natW = uploadedImg.naturalWidth;
          var natH = uploadedImg.naturalHeight;
          var outSize = OUTPUT_SIZES[sizeSelect.value];
          var W, H;
          if (outSize) {
            W = outSize[0];
            H = outSize[1];
          } else {
            var scale = Math.min(1, 1600 / natW, 2400 / natH);
            W = Math.max(1, Math.round(natW * scale));
            H = Math.max(1, Math.round(natH * scale));
          }

          var canvas = document.createElement("canvas");
          canvas.width = W;
          canvas.height = H;
          var ctx = canvas.getContext("2d");
          /* Same pan/zoom transform as the preview: cover-fill the
             output frame with the dragged focal point, no stretching,
             no empty gaps. */
          var t = imageTransform(W, H);
          ctx.drawImage(uploadedImg, t.dx, t.dy, t.dw, t.dh);

          var font = FONTS[fontSelect.value] || FONTS.upright;
          var fs = W * 0.105 * parseFloat(fontSizeInput.value);
          ctx.font = font.weight + " " + fs + "px " + font.canvas;
          ctx.textBaseline = "middle";

          var maxWidth = W * 0.85;
          var lines = wrapLines(ctx, textInput.value, maxWidth);
          var lineHeight = fs * 1.05;
          var totalHeight = lines.length * lineHeight;
          var padX = W * 0.045;
          var padY = W * 0.045;

          var align = alignSelect.value;
          var x, textAlign;
          if (align === "left" || align === "top-left" || align === "bottom-left") {
            x = padX; textAlign = "left";
          } else if (align === "right" || align === "top-right" || align === "bottom-right") {
            x = W - padX; textAlign = "right";
          } else {
            x = W / 2; textAlign = "center";
          }
          ctx.textAlign = textAlign;

          var top;
          if (align === "top" || align === "top-left" || align === "top-right") top = padY;
          else if (align === "bottom" || align === "bottom-left" || align === "bottom-right") top = H - padY - totalHeight;
          else top = (H - totalHeight) / 2;

          ctx.fillStyle = textColorInput.value;
          ctx.strokeStyle = outlineColorInput.value;
          ctx.lineWidth = fs * 0.14;
          ctx.lineJoin = "round";
          ctx.miterLimit = 2;

          lines.forEach(function (line, i) {
            var y = top + lineHeight * i + lineHeight / 2;
            if (line === "") return;
            if (outlineCheck.checked) ctx.strokeText(line, x, y, maxWidth + fs * 0.14);
            ctx.fillText(line, x, y, maxWidth);
          });

          return canvas;
        }

        /* ---------- modal ---------- */
        function openModal() {
          lastFocus = document.activeElement;
          modalOverlay.classList.add("open");
          document.body.style.overflow = "hidden";
          closeBtn.focus();
        }
        function closeModal() {
          modalOverlay.classList.remove("open");
          document.body.style.overflow = "";
          if (lastFocus && lastFocus.focus) lastFocus.focus();
        }
        closeBtn.addEventListener("click", closeModal);
        modalOverlay.addEventListener("click", function (e) {
          if (e.target === modalOverlay) closeModal();
        });
        document.addEventListener("keydown", function (e) {
          if (e.key === "Escape" && modalOverlay.classList.contains("open")) closeModal();
        });

        generateBtn.addEventListener("click", function () {
          if (!uploadedImg || textInput.value.trim().length === 0) return;
          var font = FONTS[fontSelect.value] || FONTS.upright;
          var fontSpec = font.weight + " 40px " + font.canvas.split(",")[0];
          var ready = (document.fonts && document.fonts.load && !document.fonts.check(fontSpec))
            ? Promise.race([
                document.fonts.load(fontSpec).catch(function () {}),
                new Promise(function (resolve) { setTimeout(resolve, 400); })
              ])
            : Promise.resolve();
          ready.then(function () {
            var canvas = renderToCanvas();
            canvas.toBlob(function (blob) {
              if (!blob) { showToast("Something went wrong generating your whisper."); return; }
              if (generatedUrl) URL.revokeObjectURL(generatedUrl);
              generatedBlob = blob.type === "image/png"
                ? blob
                : new Blob([blob], { type: "image/png" });
              generatedUrl = URL.createObjectURL(generatedBlob);
              resultImg.style.width = "min(100%, " + (56 * canvas.width / canvas.height) + "vh)";
              resultImg.style.aspectRatio = canvas.width + " / " + canvas.height;
              resultImg.src = generatedUrl;
              openModal();
            }, "image/png");
          });
        });

        downloadBtn.addEventListener("click", function () {
          if (!generatedUrl) return;
          var a = document.createElement("a");
          a.href = generatedUrl;
          a.download = "whisper.png";
          document.body.appendChild(a);
          a.click();
          a.remove();
        });

        updatePreview();
      })();

/* Landing page presets (set by the WordPress theme). */
(function () {
  var p = window.WHISPERER_PRESET || {};
  if (!p.tab && !p.search && !p.phraseCat) return;
  if (p.phraseCat) {
    var chip = document.querySelector('[data-phrase-cat="' + p.phraseCat + '"]');
    if (chip) chip.click();
  }
  if (p.tab === 'whisper') { var t = document.getElementById('tabWhisper'); if (t) t.click(); }
  if (p.search) {
    var input = document.getElementById(p.tab === 'whisper' ? 'whisperSearch' : 'bgSearch');
    if (input) { input.value = p.search; input.dispatchEvent(new Event('input', { bubbles: true })); }
  }
  var size = document.getElementById('sizeSelect');
  if (size) { size.value = 'pinterest'; size.dispatchEvent(new Event('change', { bubbles: true })); }
})();
