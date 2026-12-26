Session goals shows what an agent is working toward and how far it has come. The agent keeps a short list of goals while it works, and you see that list without reading back through the chat.

## What you see

- A button above the message box with a progress ring, the count and the current goal, such as "2/5 CSV export". Press it to open the full list.
- One line at the end of the chat with the current goal, the next goal and a progress bar.
- When the agent works on several goals at once, the line shows two names and the number of the others, and the button shows how many are in progress.
- When a goal is blocked, the reason and the replies you can give appear under the line and in the full list. Press a reply to send it as your message. When the goal can take more than one, tick the replies you want and send them together. A reply never interrupts a running turn. It waits for the turn to end.
- When you answer in the chat instead, the same reply gets a green check under the line. This also works for a reply sent from another device or one that waits for the turn to end. An answer that matches none of the replies shows as "Your reply". The replies open again if the goal is still blocked at the end of the turn.
- On desktop and web, "Show in chat" scrolls to the start of the last reply.

Each goal is waiting, in progress, blocked or done. While the agent works on a goal, a light moves along the ring and the bar. It stops when the agent stops. When every goal is done, the button and the line fill with green for about two seconds and then keep a light green tint. With reduced motion turned on in the system settings, the colors change without movement.

Sessions without goals show nothing.

## How it works

The plugin gives each agent a tool named `goals_set` and adds a short instruction to its system prompt. The instruction asks the agent to list two to seven goals for work with three or more steps, and to update the list whenever a goal finishes or gets blocked. For a blocked goal it also asks for the reason and for replies that would unblock it. Agents skip it for quick questions and small edits.

New sessions get the tool right away. Sessions that were already open get it with their next message. There is nothing to set up.

## Data

- Goals are stored on your Paseo host, in the metadata of the agent under `session-goals.goals`.
- The plugin makes no network requests, runs no commands and reads no files.
- The instruction and the tool calls are part of the conversation, so they go to the provider of that agent like the rest of the chat.
- While a goal is blocked, the app reads the messages you send to that agent, also the ones that wait for the turn to end, to mark the reply you chose. It does not store them or send them anywhere.

## Limits

- The agent decides when to update the list. An agent can start late or skip an update.
- The provider must accept tools from Paseo. Other providers, and background agents, show nothing.
- The agent writes the reason and the replies, and decides whether you can tick several. A goal without them only shows as blocked. If your answer words a reply very differently, it shows as "Your reply" without a check.
- On narrow screens the line leaves out the next goal.
- Paseo has no plugin API for scrolling the chat, so "Show in chat" looks for the last reply on the page. A later Paseo version can break it. The replies do not depend on it.
- The interface is in English and Korean.
- It was checked with Claude Code on Paseo 0.22.4 for Windows. The iOS and Android apps and other providers have not been tested.
