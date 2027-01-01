# Changelog

## v0.7.10

- The rabbit in the logo has two ears of the same width, in the browser icon, the selection toolbar and the floating button
- The greeting in a new chat is a little larger than in v0.7.9, and still fits the side panel at its narrowest in the same languages

## v0.7.9

- The greeting in a new chat is smaller, so it stays on two lines when the side panel is at its narrowest. In French and Italian, whose sentences are longer, it can still take three

## v0.7.8

- Pick who translates a page and how its words are translated: both are in Settings → Translation → Role and terms. The role is a news reporter, a technology reporter, a researcher or a literary translator, or what you write yourself. A term is always translated the way you wrote it, and one without a translation stays as it is. Until you set something, pages are translated as before
- Each site can have its own role and terms, which hold for its subdomains too. "Role and terms for this site" in the floating button's translation settings opens them for the page you are on. A site without a role has the one of all sites, and the terms of all sites are used there as well
- They apply to page translation and to the sentences Alt translates on the page. Terms are kept for each target language, and only those that appear in the text are sent to the model. On a page that is already translated, remove the translation and translate it again

## v0.7.7

- Pick the weight, line spacing and letter spacing of page translations: they are behind "More" in Settings → Translation → Look of translations. Each can be a little more or more than the page has, so a heading's translation stays heavier than a paragraph's. Until you pick something, translations look as before
- A font without a medium weight shows "Slightly bolder" as its regular one. Letters that join, as in Arabic, Persian and Urdu, aren't spaced apart
- "Quick translation" shows the word's translation alone, without its sentence's below. To have the word translated as the sentence means it, untick it and the AI model answers

## v0.7.6

- Tick "Quick translation" in the popup that Alt opens for a word, or turn it on in the selection toolbar's settings, and Chrome's built-in translation translates the word instead of the AI model. It needs no API key and runs on your computer. The sentence's translation stands below the word's, as Chrome doesn't know the context
- It starts off, and without an AI model it is used by itself. Chrome downloads a language's translation model the first time. For languages Chrome can't translate into (Filipino, Persian, Swahili and Urdu), it isn't shown

## v0.7.5

- Translate a sentence or a word with one key: turn on "Alt translates right away" in the selection toolbar's settings, and pressing Alt (Option) with nothing selected translates what is under the mouse instead of showing the toolbar. Press Alt there again to remove the translation. In fields, and with text selected, Alt shows the toolbar as before
- "Alt selects" above that setting picks between the two. A sentence's translation stands right below it on the page, and a word's opens in the toolbar's translation popup. The sentence around the word goes to the model too, so the word is translated in the sense it has there
- "Alt selects" starts as a sentence, for the toolbar too. It used to start as a word; if you picked one yourself, it stays as you set it
- Pick how page translations look: their opacity, size, color and font are in Settings → Translation → Look of translations, with a preview. The list has the fonts installed on your computer and a search box, and translations already on the page change with your pick. A color that would be hard to read on the page's background moves toward the page's text color. Until you pick something, translations look as before
- Alt takes the whole sentence on pages whose source breaks lines in the middle of it, and before footnote marks such as Wikipedia's [1]. It used to stop there
- Page translation shows in small tags such as those in Figma's release notes, whose box gives its own text no size. With "Translation only" the tags were left empty, and beside the original they looked skipped

## v0.7.4

- A tab with little or no text can be attached to a question. The question used to stay unsent without a word. Shizue tells the model when a page had no text to read
- When an attachment couldn't be read, a notice says the question wasn't sent. Take the attachment off and send again
- While the attached tabs are read, the send button shows that it is working, and it can't be pressed while a video's captions or a file is still being read. A tab that doesn't answer is given up on after 30 seconds
- You can go on typing after pressing "Attach this page" or taking an attachment off, with no click in the box first

## v0.7.3

- On a Gemini API key, a chat question that Google turns down as over quota is asked again without web search. Web search is on by default, and the free tier of a Gemini key has no Google Search
- A model that doesn't take web search is remembered for an hour, also while the extension rests, so its answers no longer start with a request that is refused. This was the case for Gemma 4 31B
- Gemini 4 Argon, which Google shut down, makes way for Gemini 4 Carbon. A chat or translation model set to it moves along with it

## v0.7.2

- A lighter look, as in the Shizue apps. Buttons and choices stand on a soft ground with no line around them, and the lists of chats, memos and words are plain lines with no box. In the settings a group's name is larger and a card's lines stop short of its sides. Text has a little more room between its lines
- The greeting beside the rabbit is in the apps' own pixel typeface. API keys, model ids and code are in your system's fixed-width typeface, and counts and shortcut keys in the text's own
- With "Increase contrast" on in the system, buttons keep the line around them

## v0.7.1

- Claude Opus 5.5 and Claude Sonnet 5.5 make way for Claude Opus 5.6 and Claude Sonnet 5.6, and DeepSeek V4.1 Flash moves to its 1214 release. A chat or translation model set to one of them moves along with it

## v0.7.0

- Answer from the Shizue app's brain: connect the Shizue app under Settings → Shizue app, then turn on "Search my Shizue brain" in the chat's tools. A question first looks in what the app holds: the people, promises and decisions it remembers from your recordings, your calendar and tasks, notes of recorded conversations, sentences that were said, briefings and moods. What is found goes to the model with the question and is shown under the answer, and when nothing is found the chat says so. The notes found are listed under the question, and a click attaches that whole conversation to the chat box. Shizue only reads them, and disconnecting gives the access up. It needs the Shizue app with its subscription, and this connection is the one thing that uses a Shizue server: while connected, the search terms of such a question go to api.shizue.ai, as the privacy policy says. Transcripts hold what other people said too, as the privacy policy says
- Your phone reads this browser's tabs: the same connection lets the chat in the Shizue app on your phone look in the tabs open here, by asking or by picking one, also while the computer sleeps. Banks and mail are included, incognito tabs are not. The copies are encrypted with the code you type once when connecting, which the server never gets. A browser connected before this has to be connected again
- Ask from your phone, and Shizue does it in this browser: it opens tabs behind yours, clicks and types, and asks on the phone before a new site and before sending, paying or deleting. The browser has to be open and the computer awake
- A new Sign in with ChatGPT chats with Sol and translates with Luna, whatever order the account lists its models in. Models you already chose stay
- A picture an answer names on the web is shown as a link and is not loaded
- Draft a reply: right-click a text field and pick it in Shizue's menu. Shizue reads the mail, comment or chat around the field and drafts an answer in its language, and drafts it again when you say what to write. Insert puts it at the caret and keeps what you had typed; sending is left to you. The text around the field goes to your chat model when you pick it
- Answers about attached pages and PDFs show where each part comes from: "Original" selects the line on the page, and "p. 3" opens the PDF at that page. A PDF's summary points to its pages too; a PDF from your computer shows the page number only. Copying an answer leaves these marks out
- Rewrite, in the toolbar over selected text, is marked by a magic wand in place of the pencil
- Translate Mode is gone from the chat's Study menu, which now holds Memo and Word list. Chats that used it stay as they were
- The on/off switches are drawn as in the Shizue app: a long light knob on a gray or mint track, with no outline
- Browser control shows what it does on the page: mint light around the edges, a pointer that goes to what it presses, and square dots that spread from there. It rests while the model thinks, and keeps still when the computer is set to reduce motion
- Browser control waits less: it fills a form's fields one after another and waits once at the end, reads a new page while its ads and images still load, and gives a frame that doesn't come a second
- Browser control asks the model less often: one answer can go on past the page it saw, to a menu's item or a button on the next page, by its name. It asks you only for the step that needs your OK, in its place, and goes on after it. A switch it hasn't seen is never flipped this way
- Browser control thinks at Low until you pick a thinking effort yourself, with Claude Sonnet, Opus and Fable and GPT Sol and Astra. The other models think as they did
- Fix page translation turning text on its side, one letter to a line: in badges and labels the translation stood beside the original and squeezed both, and with only the translation shown, paragraphs whose width the page sets in letters shrank to nothing
- Fix the end of the chat slipping under the edge when something appeared by itself: browser control's approval cards, an error before the first word, an answer retried after stopping
- Fix a sign-in that ChatGPT refuses, as it does with free plans, being called an expired session: Shizue now says a paid plan is needed
- Fix Discord's message field no longer sending after a translation or rewrite was put in it. Insert below also starts its own line in more editors
- Fix browser control's text not reaching Discord's message field and other editors like it: it was on screen, but what was there before was sent

## v0.6.11

- Fix chat history showing an answer's Markdown marks, such as ** and ##: it shows the answer's words, and searching history looks in those words, not in link addresses

## v0.6.10

- The logo rabbit's ears touch, with one line between them, as in the Shizue app

## v0.6.9

- The rabbit in the logo has the same fat white ears, on the toolbar icon and wherever Shizue shows its logo

## v0.6.8

- GPT-6 Astra makes way for GPT-6.3 Astra. With Sign in with ChatGPT, GPT-6 Astra and GPT-6.2 Astra are no longer offered, and a chat or translation model set to either moves to GPT-6.3 Astra
- Fix the copy button on code blocks covering the end of a long first line: the code scrolls in its own box, with the button beside it
- The two rabbits in the chat are now one, with fat white ears that lean to the right and stretch and sway when it hops

## v0.6.7

- Page translation translates what's on screen first, several paragraphs at once, and stops its requests to the model when you turn it off or leave the page
- A translation that failed says why when you can fix it: the API key or sign-in, the usage limit, or a model that can't be reached
- Chat answers and code blocks have copy buttons
- Links in a question are read and sent with it, like an attached tab. A page that needs a sign-in is named, so you can attach it as a tab instead

## v0.6.6

- Fix the square shown while a paragraph is being translated sitting at the left edge instead of the middle

## v0.6.5

- A site can be set to always translate, from the switch in the floating button's translation settings: every page you open there is translated without a click, in a new tab too. Settings → Translation lists the sites, each with a button to remove it
- The animals in the chat are larger on standard-resolution screens, redrawn by hand for that size
- Fix a stray orange square on the fox's back

## v0.6.4

- The rabbit has the logo's pale cheeks and pink ears
- The rabbit, frog, hamster and penguin are larger in the chat, closer to the other animals' size, on high-resolution screens
- Clean up stray squares and uneven outlines on the squirrel, pig, raccoon, sheep, fox, duck and frog

## v0.6.3

- The rabbit and the animals are drawn again, with shading and finer squares, and so are their faces on the floating button. Dark mode shows them in the same colors as light mode
- Shizue has a new logo, a shaded rabbit: in the browser's toolbar, on the floating button, in the selection toolbar and its cards, and in the caption menu
- The hedgehog is no longer among the animals
- Fix the duck sliding from side to side

## v0.6.2

- Fix the chat not scrolling down to the suggested questions when they appear under a summary

## v0.6.1

- The floating button and its menu have a thin outline, so they stand out on pages of their own color, such as GitLab in dark mode
- Fix the selection toolbar, its menus and its tooltips being cut off at the window's edges

## v0.6.0

- Shizue has a new look, with the colors, fonts and buttons of the Shizue apps: the side panel, the settings, memos, the word list, and everything it shows over pages and videos
- The theme can be System, Light or Dark. Until you pick one, it follows your computer instead of starting light
- In the chat, what goes with a question is at the left under the text: attach, capture an area and summarize. The tools, now switches behind a toolbox, are at the right beside the model. "Attach tabs" moved from the tools to the attach menu
- The settings are one list in place of three tabs, with the theme, the language and the shortcut first, and longer parts unfold where they are
- Every icon is drawn in lines, the floating button's menu and the selection toolbar included, and the same thing has the same icon everywhere. The rabbit and the animals stay as they were
- The buttons at the top of the side panel have their names under them instead of in tooltips. On the other screens the title stands beside the way back
- The floating button is smaller, and white, or near black in dark mode. The animal on it is now its face alone, larger and still. The menu over it has the same colors and goes as soon as the pointer leaves
- Tooltips are gray in both looks. In the selection toolbar's cards they stand under the card instead of over the answer
- The rabbit in the selection toolbar opens the side panel, and the one in a card's corner continues the answer there in the chat
- Captions with the original and its translation stand in one box that covers less of the video
- A new caption style, Mint translation + translucent
- Esc pressed in the side panel also cancels capturing an area
- Fix a list in the caption menu staying over the video after the menu closed
- Fix captions made from YouTube's automatic ones going away between sentences while the speaker goes on: they stay as long as YouTube's own line, and over a short pause until the next sentence
- Fix YouTube's controls going away when the pointer moves from the caption button onto its menu
- Fix the animals on the floating button, beside messages and in the selection toolbar's cards looking broken on some screens: every square of them is the same size

## v0.5.15

- In dark mode the selection toolbar, its menus and its cards have dark colors of their own instead of being the light ones inverted, so their text no longer looks thin and nothing shows on pure black. Tooltips on the toolbar and the cards are gray with white text, as on the toggle's buttons
- The selection toolbar, its menus, its cards and its settings, and the link preview card are set in the chat's answer font
- The link preview card has dark colors of its own in dark mode too, instead of the light card inverted to pure black

## v0.5.14

- The selection toolbar's settings, in its ⋯ menu, now set the language text you read is translated into, the same one as in the side panel's settings, so you can change it without opening the side panel
- A language picked in a translate card stays for the next one. For text you read it changes the translation language that page translation and captions use too; for what you wrote in a field it is kept on its own, instead of in a separate setting
- Pressing Alt (Option) over text you already selected keeps the whole selection and shows the toolbar, instead of narrowing it to the word or sentence under the mouse

## v0.5.13

- Pressing Alt (Option) over text selects the word or sentence under the mouse whichever way the selection toolbar shows, not only in its Alt mode: the toolbar appears beside it, even when selecting shows the rabbit first, and Alt over other text moves the selection there. Choosing a word or a sentence is in the toolbar's settings in every mode

## v0.5.12

- In the selection toolbar's Alt mode, pressing Alt (Option) shows the toolbar for text you already selected, and with nothing selected it selects the word under the mouse first. With the toolbar open, pressing Alt over other text moves the selection and the toolbar there. Choose a word or a sentence in the toolbar's settings
- Ukrainian joins the languages Shizue can be shown in and translate into
- The toolbar's settings show how it appears in full in Russian, German, Spanish, French, Italian, Portuguese and Swahili, instead of cutting it off

## v0.5.11

- Selecting text shows a faint rabbit beside it. Press it for a toolbar that translates the selection or asks about it, looks up a word or phrase in the page, explains a sentence simply, and summarizes a longer passage, with the answer in a small card next to the text. Copy it, save it to memos, or continue it in the side panel chat without asking again
- In a text field the toolbar fixes grammar, rewrites the selection (naturally, shorter, in more detail, more polite, more casual, or as you say) and translates your writing. The fix card marks each change, and Replace or Insert below puts the result in the field, where it can be undone
- The toolbar can show its rabbit first, the toolbar right away, or only while you hold Alt (Option), everywhere, only in text you read, or only in fields you write in. Turn it off on a site or everywhere from its menu, and change it in Settings → Layout. It starts off on Google Docs and Figma

## v0.5.10

- Signing in with ChatGPT again lets you pick any account: each sign-in starts fresh instead of going straight to the account saved before, so a sign-in OpenAI ended no longer leaves you stuck on that account
- When OpenAI ends your ChatGPT sign-in, the chat says so in your language with a button that opens the AI provider settings, instead of a system error with an English line under it. Once you sign in again, it says you're signed in and Retry gets the answer
- Fix a ChatGPT sign-in that could end for good when the checks after a token refresh failed

## v0.5.9

- A new lock button at the top of the floating button's menu lifts a page's blocks on selecting and dragging text, right-clicking, and copying and pasting, in the page and its frames, until the page reloads. While it is on, the lock opens and shows a check; press it again to put the page's blocks back
- GPT-6.1 Sol makes way for GPT-6.2 Sol. With Sign in with ChatGPT, GPT-6.1 Sol is no longer offered, and a chat or translation model set to it moves to GPT-6.2 Sol

## v0.5.8

- The characters beside messages and on the floating button match the Shizue app: the two bunnies and sixteen new animals take the place of the cows and chickens. A message keeps the same character every time it shows
- Fix the GitHub and privacy policy links, which pointed to the repository's old name

## v0.5.7

- Pasted text, files and attached tabs, with or without images, can be sent with Enter without typing a question. A chat started this way is named after its first attachment

## v0.5.6

- Page translation and page image translation in a PDF tab say they don't work on PDFs and suggest summarizing the PDF or asking about it in the side panel, instead of turning on and translating nothing
- Summarizing a PDF tab says "Summarize this PDF", as a video's summary says "Summarize this video": in the floating button's menu, on the side panel's summary button, in the request it sends and in its title in History. This includes PDFs whose address doesn't end in .pdf
- Fix the summary of a PDF open in a tab reading an empty page: it now reads the PDF's text, under the title the tab shows. A scanned PDF with no text, or one larger than 50 MB, says so instead

## v0.5.5

- The summary button shows its request and the answer's loading dots as soon as you press it, instead of only once the page or video has been read. It waits while the page is read, so a second press doesn't summarize twice, and pressing it during an answer stops that answer and summarizes at once, like sending a new question
- "Attach tabs" in the Tools menu counts what the next question carries against its limit, like 5 / 5, so you can see why the other tabs are off once it is full. Why a Chrome Web Store tab can't be attached is in its (i)
- Claude Fable 5.1 makes way for Claude Fable 5.2
- The recent chats a new chat shows to pick up where you left off no longer have a chat icon, so more of each title fits
- Fix the "Translate settings" tooltip staying beside the floating button after you close the page's translation settings popup by clicking elsewhere

## v0.5.4

- Chrome Web Store pages, which Chrome keeps extensions out of, can't be attached, summarized, translated or controlled by the browser agent. The summary button, the Tools menu and Shizue's right-click menu say why instead of failing
- Fix the reason a browser agent run stopped at once (on a page it can't work on) disappearing from the answer

## v0.5.3

- An attached tab that goes to another page or changes its title stays attached, and its chip and its row in "Attach tabs" show the new title

## v0.5.2

- The open tabs to attach moved from the Attach menu to "Attach tabs" in the Tools menu, next to "Find in open tabs"

## v0.5.1

- Web search is on by default: the model searches only when the question needs it, and you can see each search (what it looked up, the pages it opened, how many results) in the thinking block as it happens. Click a search to list the pages it found and open one in a new tab. Turn it off with "Turn off web search" in the Tools menu
- The thinking block can be folded while the model is still working, and keeps its newest line in view until you scroll up
- An answer from a web search cites each page only where it first comes, instead of after every paragraph; the page stays listed under Sources. Citations now look like the Sources list, a link icon and the site in gray, instead of underlined links in brackets
- Web search through OpenRouter uses its new search tool, and OpenAI models keep their reasoning effort while they search
- Translate Mode, Memo and Word list are now together in one Study menu on the toolbar
- In a chat with Translate Mode on, answers come from the translation model
- Token usage moved from the chat toolbar to the bottom of Settings → Models
- The button that captures a part of the page now shows a crop mark instead of scissors
- Setting descriptions and the file types you can attach are now in (i) tooltips, and an empty browser control list is hidden
- Fix the caption menu's language list being hidden under YouTube's top bar or overlapping the menu
- Fix links in answers opening inside the side panel instead of a new tab; they are now underlined
- Fix wrong or awkward translations in the interface, in 23 languages, and the missing period at the end of some hints
- Fix tooltips flickering when the Tools, Study or Attach menu closes
- Fix the checkboxes in the Tools and Attach menus looking dark in light mode
- Fix Settings running off the side panel when it is taller than the panel; it now scrolls inside it

## v0.5.0

- Browser control does more per step: it can do several actions at once (filling in a whole form in one step), press keys such as Enter, Escape and the arrows, point at a menu to open it, and put one of your images into an upload field
- Your turn: when a page needs you (a sign-in, a CAPTCHA, a choice only you can make), browser control hands the tab over with "Your turn" on the pill and goes on when you press Continue. It can also ask you to click the thing it should use, when it can't tell which one you mean
- Site permission and a plan: before working on a site that is new to the task, browser control asks on a card ("Allow this time" or "Always allow this site"). A longer task, or one that goes to other sites, shows its plan and the sites first, and once you start it, it doesn't ask again for those sites. Sending, paying and deleting still ask each time. Always allowed sites can be removed in Settings → Browser control
- Site tips: when browser control had to search for how to do something on a site (a hidden menu, an unusual flow), it offers a short tip at the end. Remember it, and it reads the tip the next time it works there. Tips can be deleted in Settings
- Run in a separate tab: under browser control in the Tools menu, turn on "Run in a separate tab" and it works in a copy of your tab, in a "Shizue at work" tab group, while you keep using yours. Show its tab or take over at any time
- Fill a form from another tab: right-click a field and choose "Fill this form from an open tab", pick the tab that has the details (a résumé, an order, an email), check the values Shizue proposes and fill them. Shizue never submits the form, and leaves passwords, card numbers and checkboxes to you
- Find in open tabs: turn it on in the Tools menu, and each question looks through your open tabs for the ones that answer it and attaches them
- Search history: turn it on in the Tools menu, and each question looks through your past chats and the pages you visited. You see what was found and choose whether to send it with the question. The search runs on your computer, and banking, payment, health and mail sites are passed over
- Pick up where you left off: a new chat shows your recent chats whose pages are still open, and picking one opens it with those tabs attached again
- Unsent questions are kept: what you typed in a chat box stays there for 7 days, even when you switch chats, open the memo or close the browser
- Link preview: right-click a link and choose "Preview link" to see three key lines of the page and its reading time without opening it
- Look up in this page: select a name or term and choose "Look up in this page" to have it explained from the passages of the page that mention it, each point linked to its passage. Only what you've read so far is used, so nothing ahead is given away
- Attach Office files: Word (.docx), Excel (.xlsx), PowerPoint (.pptx), HWPX and EPUB files can be attached and asked about. An old .hwp file gets a note to save it as HWPX or PDF
- Translation style for Korean and Japanese: in Settings → Page translation, choose formal, polite or plain written style for page translation, or Auto to follow the page. Video and meeting captions keep each speaker's own way of talking
- Fix meeting captions not starting in company Teams that goes through Microsoft Defender for Cloud Apps
- Fix Stop on browser control's pill doing nothing on pages that catch every click
- Fix Claude Haiku 5.5 answers stopping at 4,096 tokens with a Claude API key

## v0.4.2

- Browser control moves faster: it no longer sits through the same pause after every action. It reads the page again as soon as the page has answered, about half a second after a click that changes it instead of more than a second, and waits longer when a new spinner shows more is coming
- Mint captions: the "Yellow translation" caption style is now "Mint translation", in Shizue's color. If you picked it before, you get the new color

## v0.4.1

- Talk to browser control while it works: type in the chat box and press Enter to change or add to the task, and it takes that up at its next step. When it needs something only you know, it asks on a card in the panel and waits for your answer in the chat box
- Browser control stops going in circles: an action repeated on a page that didn't change is pointed out to it once, and the time after it stops and says so
- Browser control sees the screen: with a chat model that reads images, it looks at the tab when the page's text isn't enough, with its controls numbered, and can click a spot on the screen. It can also open a page in a new tab and go back and forth between its tabs
- Site tools: on a site that offers its own tools to AI agents (WebMCP), browser control uses them instead of clicking through the page, and asks first before one that the site says has consequences, or that sends, deletes or pays. Sites without them work as before
- Browser control goes further: a task can take up to 100 steps instead of 25, so longer jobs finish instead of stopping with "Stopped after too many steps". The stop button still ends it at any time
- YouTube captions start sooner and cost less: translation keeps up to 5 minutes ahead of where you are, even while paused, instead of the whole video. Jump to a part not translated yet and it starts there at once. Each line shows as soon as the model writes it, and a line the model skipped is asked for again. During an ad, the video's captions are loaded and the connection to the model opened, so translation starts as soon as it ends. Downloading a subtitle file translates the rest first, with its progress shown
- Translated captions are kept: YouTube, Netflix and other sites' subtitles you've watched show their translation at once for 30 days, without asking the model again
- Highlight spoken words: in the YouTube caption menu, turn on "Highlight spoken words" to color each word of auto-generated captions as it's said. It's off unless you turn it on
- Mint captions: the caption style that showed the translation in yellow now shows it in Shizue's mint
- Move YouTube captions: drag them anywhere in the player, and they stay there for every video. Drag their top right corner to make them larger or smaller, and double-click them to put them back at the bottom
- Captions on more sites: a video with its own caption track on any other site (video.js, Plyr, JW Player and plain HTML players) gets Shizue's captions button at its top right, like lecture videos
- Live captions hear names better: on-device speech recognition listens for the names in the stream's title, channel and category, so a game or a person is written as they are
- Summaries and attached tabs read the page's main content: menus, sidebars, headers, footers, buttons and cookie banners are left out, so the model gets the article itself and the ¶ line numbers point into it. A page with little text that way is read whole, as before
- Claude API key chats cost less: the conversation is cached, so the follow-up questions about a long page, file or video are billed at a tenth for what was already sent (the first question costs a quarter more for it)

## v0.4.0

- Browser control from the page: the top item of Shizue's menu on the page is now Browser control, in place of Memo. It opens the side panel on a new chat with browser control on, even when the panel is closed or showing the memo or word list; a chat that is still answering finishes first. Memo still opens from the memo button in the chat
- Browser control works in embedded forms: contact, booking, sign-up and checkout forms that a page embeds from another site are read, filled in and clicked like the rest of the page. The same rules hold there: it never types into password or card fields, and asks before sending or paying unless "Don't ask first" is on. Frames you can't see are left out, and a CAPTCHA is left for you to solve
- Browser control thinks at High at most: with thinking effort at Extra or Max, each step thinks at High, so steps come sooner, while chat answers keep the level you chose
- Fix browser control stopping partway with a model that thinks, when a step's thinking ran out of room (with an API key or OpenRouter)

## v0.3.25

- Browser control: turn on "Browser control" in the Tools menu and Shizue does what you ask in the current tab, clicking, typing, choosing, scrolling and opening pages one step at a time. The steps show above the answer as it works, and a frame and a pill on the page say it's at work, with a button to stop. Before anything that sends, deletes, pays or can't be undone, it asks you on a card in the panel first. It never types into password or card fields, and treats what the page says as content, not instructions
- Ask Shizue to do something in your tab with browser control off, and a card under the answer offers to turn it on and do it, in one click
- Don't ask first: under browser control in the Tools menu, turn on "Don't ask first" and Shizue sends, deletes and pays in that chat without the approval card. It still never types into password or card fields, and the steps it did without asking are marked. A new chat turns it off
- Tools button: the chat model, web search, browser control and thinking effort have their own button at the right end of the chat box's toolbar. The paperclip now holds what goes with a question: open tabs, files, images and a screen capture. Capturing a part of the page has its own button (the scissors)
- Change the chat model from the Tools menu: it lists the models you can use with the provider you're on (the ChatGPT sign-in models, or those of your API keys and local server). Picking one changes the chat model in Settings too, and thinking effort shows the levels that model takes
- Select all open tabs: the open tabs list in the paperclip menu has "Select all" and "Clear all" at its top right
- Translate images on a page: right-click an image and choose "Translate image", or "Translate all images on page" for a manga chapter or webtoon, and the translation is drawn over each bubble and caption. Hover an image for a button that shows the original. It uses your chat model, so it needs one that reads images, and translated images are kept for 30 days
- Lecture captions: on Coursera, Udemy, TED and Vimeo, hover a video and click the captions button at its top right to read its captions translated, in the caption styles of the other sites. On Udemy, turn on its captions first
- Meeting captions: in Google Meet, Microsoft Teams and Zoom in the browser, turn on the meeting's captions and Shizue's button at the bottom left translates them live, under each speaker's name. Turn on Chrome's on-device translator in the button's menu to keep what is said on your computer; otherwise your translation model translates
- Disney+, Prime Video and Max: turn on the site's captions and click Shizue's button on the player to read them translated
- Long chats keep going: once a chat fills most of the model's context, its older turns are folded into a summary the model reads instead, and the newest stay whole. A chip by the chat box shows how full the context is from half way
- See the model think: models that show their thinking show it above the answer as it comes, folding into "Thought for 12s" once the answer starts, and ChatGPT sign-in models show theirs too
- Thinking effort: in the Tools menu, or in Settings → Models under the chat model, slide to choose how hard the model thinks: Low, Medium or High, and Extra and Max for the GPT-6 and Claude models (Max for DeepSeek). Only the levels the chosen model takes are shown, and a level it doesn't take is sent as its highest. Models that think by default, such as GPT-6.1 Sol, Gemini 4 Argon, Claude Opus 5.5 and Claude Fable 5.1, think at Medium too and show their thinking
- New models: GPT-6 Astra, Gemini 4 Argon, Claude Fable 5.1 and Claude Opus 5.5. Claude Sonnet 5 and Claude Haiku 4.5 make way for Claude Sonnet 5.5 and Claude Haiku 5.5, and DeepSeek V4.1 Flash moves to its 1017 release
- Questions to ask next: under a summary, Shizue suggests a few questions to ask about it; click one to ask it, and the Detailed analysis button follows them
- Ask about the moment: in a chat about a video, the "This moment" chip sends your question with the time the video is at, so "what is this?" is about what's on screen
- Page translation remembers: translations are kept for 30 days, so a page you come back to shows its translation at once, without asking the model again
- Text already in your language isn't sent for translation
- Page translation tells the model what the page is (its title, description and site), so terms are translated in context
- Private details stay on the page: emails, phone numbers, card numbers and API keys aren't sent to the AI when a page is translated. It's on by default, in page translation's settings
- A paragraph whose translation failed gets a retry button; one click tries again every paragraph that failed
- Page translation reaches into web components (open shadow roots), so their text is translated too
- Translation with Gemini 3.8 Flash on a Gemini API key asks for the lowest thinking level the model has, as it has no "minimal"
- Fix the Display row spilling out of the page's translation settings popup

## v0.3.24

- Translation only: in page translation's settings, set Display to "Translation only" to hide the original text and read just the translation. Switching back shows the original again without translating anew
- Code and math stay as they are: code, keyboard keys and formulas inside a translated paragraph keep their original form
- YouTube's auto-generated captions are translated sentence by sentence: the recognizer's broken lines are joined into whole sentences, and long ones split where the speaker pauses
- YouTube captions are translated with the lines around them, as on Netflix: each batch goes with the few lines before it and their translations, and the lines that follow. A sentence split between batches reads as one, and names and terms are more consistent from one batch to the next
- Caption display and style: show the translation only, the original and translation in either order, or the original only, in a default, translucent, outline or yellow-translation style. The choice applies on YouTube, Twitch, Netflix and X
- Save YouTube subtitles as an SRT file: "Save subtitles" in the caption menu downloads the original, the translation, or both. The translation can be saved once it's done, with its progress shown until then
- X videos: hover a video that has captions and click the button at its top right to read them translated
- On a YouTube watch page, speech recognition listens in the language of the audio track playing, following a switch to a dubbed track, or else in the language of the video's auto-generated captions
- Page translation keeps to the content: menus, tabs, buttons, dates, breadcrumbs, tables of contents and text hidden for screen readers stay as they are on every site. On Wikipedia, GitHub, Stack Overflow, Reddit, Hacker News, X, YouTube, LinkedIn, dev.to, Medium and Substack (on publications' own domains too), user cards, counts and sidebars are left out as well, so the article, post and comments are what gets translated. A Hacker News comment is translated whole, its first line included
- Netflix captions can start on their own: Auto-activate in the caption menu has YouTube's choices, judged by the language of the title's original subtitles. A title you turn off stays off, and the next episode starts again
- The toolbar button shows a ✓ on a tab whose page is being translated
- Translations into Arabic, Persian and Urdu read right to left, on pages and in captions, and each translation is marked with its language, so Japanese and Chinese show in their own glyphs on a page in another language
- When a provider turns translation requests away for coming too fast, Shizue waits as long as it asks (or a few seconds) and tries again, up to 3 times, instead of failing. A daily quota or used-up credits still show an error
- Fix the caption toggle showing on vertical YouTube embeds
- Fix page translation skipping the body of some pages, such as MDN's and Substack's
- Fix YouTube captions going blank on a line the model left untranslated (it shows the original now), and a line showing twice in bilingual captions when it has no translation yet

## v0.3.23

- YouTube videos embedded on other sites get Shizue's caption translation too: the toggle sits with the player's own buttons, and the captions and menu fit the player's size

## v0.3.22

- Delete a message you sent: hover it and click the trash icon, and the rest of the conversation after it goes too, since every later answer read it
- Fix bold text not showing in Korean, Japanese and Chinese answers when it ends with a quote or bracket right before the next word

## v0.3.21

- Sources in detailed analysis: with web search on, each finding from the web gets a "Source" chip that opens the page it came from
- Scrolling up while an answer is still coming lets you read: the chat stops following the answer until you scroll back to the bottom
- Summarize a Netflix title: on a watch page, the summary is made from its subtitles, with the times of each part, and the button says "Summarize this video"
- Fix lists in answers showing no bullets or numbers

## v0.3.20

- Summaries fit what you're reading: a paper gets its method, results and limits, news what happened and what comes next, a tutorial its steps in order, a review or investing piece the verdict or outlook for each product or company, a meeting its decisions and action items, and so on for lectures, interviews, essays and recipes
- Scenes in video summaries: each part of a YouTube video's summary shows the frame where that part starts. Click it to play from there
- Page summaries point back to the page: each part has an "Original" button that selects where it starts in the page and scrolls there, or opens the page again if its tab is closed
- Detailed analysis: a button under a summary asks for a longer report that keeps the numbers, names, steps and caveats. With cloud models it also searches the web for what the page doesn't say (who wrote it, whether its key claims hold up, newer figures, opposing views) and works what it finds into the report, saying where each finding comes from
- Chat with a Netflix title: attach a Netflix tab and Shizue reads its subtitles, so times like [12:34] in an answer play it from there
- On YouTube, the summary button and request now say "Summarize this video"

## v0.3.19

- Firefox: Shizue now runs in Firefox, in the sidebar beside the page. The toolbar button and Ctrl+Shift+E (Cmd+Shift+E on Mac) open and close it. On Firefox for Android, it opens in a tab
- Attaching a YouTube tab to a chat now says "Attach this video" instead of "page", and the chat box asks about the attached videos
- The word list's home button is now a back arrow

## v0.3.18

- Chat with a video: attach a YouTube tab and Shizue reads its captions, so answers can say what was said and when. Times like [12:34] in an answer are buttons that play the video from there. The chip shows "with captions", or "without captions" when a video's captions can't be read and its page text is sent instead
- Summaries of a YouTube page are made from its captions, with the times of each part
- Look up caption words: with bilingual captions on YouTube, Netflix or Twitch, click a word in the original line to see its part of speech, base form, reading (Japanese and Chinese) and meaning in that line, from your translation model. The video pauses while it's open (not on live streams) and plays again when you close it
- Word list: save a word from that popup with its line, the line's translation and a link to that moment in the video. The book icon in the side panel opens the list, where you can search, delete and export a CSV for Anki
- Smaller download: math fonts ship only as woff2

## v0.3.17

- Attach files to a chat: the paperclip button and drag-and-drop take text and code files as well as PDFs, and pasting more than 2,000 characters attaches the text as a "Pasted text" chip instead of filling the chat box. Pages, files and pasted text share the limit of 5
- Type @ in the chat box to pick open tabs to attach, searched by title or site. With the tab group permission, the list can also show your tab groups and attach a whole group at once
- Capture an area: from the paperclip button, drag over part of the current tab to send just that part as an image, for models that read images. Esc cancels
- ↑ in an empty chat box brings back this chat's earlier questions, and ↓ goes forward again. Pressing Enter while an answer is still coming stops it and sends your new question instead
- Math in answers is typeset, inline and as blocks, while prices like $5 stay plain text
- Charts: when numbers suit one, answers can draw a bar, line or area chart, with a button to see the same numbers as a table
- Web search: turn it on from the paperclip button and cloud models search the web while answering, with the sources listed under the answer. It stays on until you turn it off. Local models can't search the web
- Auto memory: in Settings → General, turn on "Remember from chats" and Shizue picks out lasting facts about you (your work, how you like answers) from each chat you leave and uses them in later chats. Every fact is listed there to delete one by one or all at once. Off by default
- Fix local model translations arriving all at once instead of streaming in

## v0.3.16

- Attach more to a chat: the paperclip button lists the web pages open in this window to tick on or off, attaches a PDF file from your computer, and captures what the current tab shows as an image for models that read images. Pages and files share the limit of 5
- PDFs: a PDF open in a tab or picked from your computer is read for its text, Korean, Japanese and Chinese included. A scanned PDF with no text isn't sent, with the reason shown
- Search your chats: a search box at the top of History finds conversations by what their messages say and marks the match
- Page translation keeps up with the page: text that appears after translation starts (late-loading paragraphs, infinite scroll, sections that open, a new page in a single-page site) is translated without scrolling, text the page changes is translated again, and text inside frames is translated too

## v0.3.15

- Custom instructions: in Settings → General, tell Shizue about yourself and how you want answers (up to 1,500 characters). Every side panel answer follows them: chat, page summaries, selection actions and image descriptions. Page and caption translation don't use them
- Attach pages to a chat: the tab you're viewing appears above the chat box; click it to send that page's text with your question. Switch tabs to attach up to 5 pages. Attached pages stay with the conversation for follow-up questions, and a page with almost no text or one Shizue can't read isn't sent, with the reason shown
- GPT-6.1 Terra joins the OpenAI and OpenRouter model lists. With Sign in with ChatGPT, GPT-5.6 Terra and GPT-5.6 Terra Pro are no longer offered
- The model list now updates from shizue.net about once a day, so new models can appear without an extension update, and a model you picked that is retired moves to its successor. The request carries no personal data; see the privacy policy

## v0.3.14

- YouTube captions work again on videos YouTube dubbed automatically: Shizue uses the original language's captions instead of a dub's machine-translated ones, and Auto-activate sees the language the video is really spoken in
- YouTube captions: when a video has its own captions in your target language, Bilingual shows the original language's captions with them
- Netflix: opening the caption menu pauses the video and Activate plays it, as on YouTube
- Twitch captions: the "Stream language" row is now "Spoken language", as on YouTube

## v0.3.13

- Bilingual captions on YouTube live streams and on videos without captions: Shizue reads a live stream's captions from YouTube's own, and uses on-device speech recognition when a video has none. The caption menu gains Caption source, Spoken language and Chrome built-in translation rows
- YouTube live captions are read 12–21 seconds ahead from what the player has already downloaded, so LLM translations are ready when a line appears
- YouTube captions: "Auto-activate" in the caption menu turns captions on by themselves for videos spoken in a language you pick, or in any language other than your target language. Deactivate keeps that video off
- The YouTube caption button comes back after a mid-roll ad
- Netflix: the caption button sits before the next-episode button, at the size of Netflix's own buttons, and closed-caption tracks are marked [CC] in the original subtitles list
- Caption menus always show the language list's scrollbar, so it's clear more languages follow

## v0.3.12

- Bilingual captions on Netflix: Shizue shows the title's subtitles in the language being spoken (closed captions first, also on a dub) together with your target language, and you can pick another original track from the caption menu
- When Netflix has subtitles in your target language, Shizue pairs them with the original lines, with no AI request and no API key. Otherwise your LLM translates ahead of playback, with the lines around each batch as context
- Netflix captions show the original right away and fill in translations as they arrive, carry on into the next episode, and work in fullscreen. Netflix has its own Bilingual switch, on by default
- Settings: hide the Netflix caption button
- YouTube captions: Traditional Chinese (zh-Hant) tracks are recognized as Traditional Chinese

## v0.3.11

- Chat replies stay in your chosen language, page summaries included, but when you ask for another language (say, an email draft in English) Shizue now writes it in that language instead of refusing

## v0.3.10

- Twitch captions: the caption menu's "Chrome built-in translation" switch (on by default) picks the translator. On, Chrome's on-device translator translates everything; off, your LLM does. A line's translation no longer changes after it appears
- With the streamer's own captions, Shizue reads them a few seconds ahead from video Twitch's player has already downloaded (up to about 30 seconds on VODs), so LLM translations are ready when a line appears and lines no longer wait for a pause

## v0.3.9

- Twitch live captions translate with Chrome's on-device translator by default and update the line being spoken every 0.3 s; turn on AI translation in the caption menu to use your LLM instead
- Twitch captions show one line at a time (about 80 characters), and each line disappears after 6 seconds
- Twitch auto captions use speech recognition only when on-device recognition is available; picking speech recognition downloads the on-device model right away, and consent is asked only for cloud recognition
- The Twitch caption menu keeps the player controls visible while open, closes when you leave the video and the menu, and opens its submenus to the left
- Twitch captions find the player more reliably
- Sign in with ChatGPT is translated into every supported language

## v0.3.8

- Bilingual captions on Twitch, like on YouTube, for live streams and VODs: Shizue translates the streamer's own captions or Stream Closed Captioner, and recognizes speech on streams without captions (on-device recognition is a one-time download from the caption menu)
- Twitch captions work in theatre mode and fullscreen, and pause while an ad plays

## v0.3.7

- Settings show the panel shortcut you actually have (or "Not set"), and "Change" opens Chrome's shortcut page with the new keys showing up in the panel as soon as you press them

## v0.3.5

- New look: the mascot and the extension icon are now a blue bunny

## v0.3.4

- Add ChatGPT sign-in and automatically restore disconnected page scripts
- GPT-6 Sol is updated to GPT-6.1 Sol
- Show page translation loaders only for batches currently being translated
- Fix a previous chat briefly appearing when opening a page summary; reopening the side panel starts a new chat while keeping saved history
- Speed up side panel startup and settings opening, and remove repeated loading when reopening settings
- Fix the white flash on dark-mode startup and dark-mode settings and memo icon colors
- Remove the extra Shizue label from the loading screen

## v0.3.3

- Fix Cmd/Ctrl+Shift+E and the in-page toggle not closing the side panel after the browser had been idle for a while

## v0.3.2

- Local models: the settings show what's connected, the server and its models, instead of an address form. When no server is running or it has no models yet, Shizue says what to do and connects on its own once you start the server or download a model. Enter an address only when you need a different one
- The Connect and Validate buttons no longer flash a spinner for checks that finish within a moment

## v0.3.1

- Chat history and the memo list no longer flash their empty message while loading, and the Connect and Validate buttons keep their size while they work
- Local models: clearer message when the connected server has no chat models

## v0.3.0

- Local models: in Settings → Models, choose "Use a Local Model" to use Ollama, LM Studio, or llama.cpp running on your computer, with no API key. Shizue finds the server at its default port, or you can enter its address. Chat and translation can use different local models
- Local models (Ollama): when a text is longer than the model can read at once, only its beginning is used, and a note under the reply says so
- Add Gemma 4 31B (Gemini key or OpenRouter)
- Page translation: fix translation failing while the side panel was open
- Page translation: the loader now shows on pages whose paragraphs keep their line breaks, and on paragraphs still waiting their turn

## v0.2.9

- License: Shizue is now MIT-licensed
- OpenRouter: requests carry `HTTP-Referer: https://shizue.net` and `X-OpenRouter-Title: Shizue`, so usage is counted under the Shizue app on OpenRouter. They identify the app, not you

## v0.2.8

- Context menu: right-click selected text to translate, explain, summarize, or fix its grammar. The answer opens in the side panel chat, quoting the selection and linking its page
- Translating a selection uses the Translate Target Language setting

## v0.2.7

- YouTube captions: fix AI captions not showing up after Activate on some videos
- YouTube captions: the subtitles (CC) button is no longer toggled on every video page load, only on Activate when needed
- YouTube captions: when the AI returns the wrong number of lines for a chunk, it's retried in smaller parts instead of leaving the whole chunk untranslated

## v0.2.6

- Add DeepSeek V4 Pro and DeepSeek V4.1 Flash (OpenRouter only)
- Image upload and the image context menu actions are disabled for models that don't accept images (DeepSeek V4 Pro); earlier images in a thread are left out for them

## v0.2.5

- Chat: tildes (e.g. "3~5") no longer render as strikethrough

## v0.2.4

- Onboarding: fix the provider dropdown showing OpenAI while OpenRouter was selected

## v0.2.3

- Onboarding: OpenRouter is now the first and default option in the provider list

## v0.2.2

- Fix the side panel not opening from the floating button (and its summarize, memo and image actions)
- Settings: OpenRouter is now the first option under AI Provider; the Connection setting is gone
- Each model uses whichever of its provider key and the OpenRouter key is registered; with both, the new "Prefer OpenRouter" checkbox decides

## v0.2.1

- Support OpenRouter: one OpenRouter API key for every model (Settings → Models → Connection)
- Add OpenRouter to the onboarding provider options

## v0.2.0

- Remove PDF translation (the translation server is shut down)
- Update models: GPT-6 Sol/Luna, Gemini 3.8 Flash/3.5 Flash-Lite, Claude Sonnet 5/Haiku 4.5
- Stop sending `temperature` to models that reject it; low-reasoning mode for translation
- Accept new Gemini API key format (`AQ.…`) and fix Anthropic key validation (CORS)
- Sanitize translated HTML before inserting it into pages
- Show provider error details in chat; recover when the stream connection drops
- Fix settings not loaded right after the service worker restarts
- Fix token usage provider/model attribution and streaming usage totals
- Fix page translation assigning translations to the wrong elements
- Limit page text sent for summaries
- Upgrade LangChain 1.x, WXT 0.21, Vite 7, and security patches

## v0.1.15

- Memo App Feature
- fix Chat duplicate issue

## v0.1.14

- Use images in chat
- describe image
- extract text from image
- use A/D key to navigate Youtube captions
- support Anthropic

## v0.1.13

- robust translate mode in chat

## v0.1.10

- limit number of pages in PDF translation

## v0.1.9

- increase PDF translation file limit to 40MB

## v0.1.8

- PDF Translation

## v0.1.7

- API Token Usage Monitoring
- Added ability to hide menu on specific websites

## v0.1.6

- Control Youtube caption size

## v0.1.5

- fix minor bugs

## v0.1.4

- Bilingual mode for Youtube Translation

## v0.1.3

- Support Gemini models
  - Gemini 2.5 Flash
  - Gemini 2.5 Flash Lite

## v0.1.2

- Support Youtube Caption Translation

## v0.1.1

- Support Dark Mode

## v0.1.0

- First Deployment
- Support OpenAI Models
- Side Panel Chat
- Bilingual Reading
- One Click Page Summary
