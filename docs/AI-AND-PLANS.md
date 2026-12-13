# Category plans and AI

## Category plans

Go to **Admin → Plans & payments → New plan**.

1. Give the plan a name and a monthly price, for example "Property" at PKR 300.
2. Choose **Fixed categories** and tick the categories it unlocks. Ticking a category also unlocks its sub-categories.
3. Set how many **AI drafts a month** it includes. Use 0 for none.
4. Create a monthly plan at the same price in Safepay, and paste its `plan_…` ID into the plan.
5. Click **Create plan**. It now appears on the Subscription page.

How customers see it:

- The **main plan** (full access) always covers every document.
- A customer can hold several plans at once, for example Property plus Affidavits.
- In the library, documents their plans don't cover show **Unlock with a plan**. That button takes them to the Subscription page, where the plans that include the document are highlighted.
- When you change a price, existing subscribers keep the price they signed up at.
- Untick **Offer this plan to customers** to stop selling a plan. Existing subscribers keep it until they cancel.

### "Pick a category" plans

One price, and the customer chooses the category at checkout. For example, "Any one category: PKR 300".

1. **New plan**, then choose **Customer picks**.
2. Set how many categories they pick for the price (usually 1).
3. Tick the categories they may pick from, or leave all unticked to offer every main category. New main categories are then offered automatically.
4. Add the Safepay plan ID and click **Create plan**.

How it works:

- On the Subscription page the plan has a **Choose your category** list. Categories the customer already has are greyed out.
- When they arrive from a locked document, that document's category is selected for them.
- Picking a category also unlocks its sub-categories.
- The pick is fixed once paid. To add another category, the customer buys the plan again and picks that one, which gives a separate monthly subscription. To switch, they cancel the old one and subscribe again.
- While people hold the plan, you can change its price, name and wording, but not its type or how many categories they pick. To change those, create a new plan and stop offering the old one.

## AI connections

Go to **Admin → AI connections → Add an AI connection**. Choose the provider, enter the model and paste the API key:

| Provider | Where to get a key | Example model |
|---|---|---|
| OpenAI (ChatGPT) | platform.openai.com → API keys | `gpt-6.2-sol` |
| Anthropic (Claude) | console.anthropic.com → API keys | `claude-sonnet-5-5` |
| Google (Gemini) | aistudio.google.com → Get API key | `gemini-3.8-flash` |
| Other (OpenAI-compatible) | OpenRouter, DeepSeek, Groq, Mistral… (also enter the base URL) | per provider |

Click **Test** after adding a connection. The **default** connection is used for everything.

How keys are protected:

- They are encrypted with your `FORM_DATA_KEY` before being stored.
- They can't be read through the website's database API.
- After saving, only the last 4 characters are ever shown.

Each AI request is billed to your account with that provider.

### Generate a template (admins)

Go to **Admin → Generate with AI**:

1. Choose an existing document, or create a new one (name and category).
2. Describe what the template must cover.
3. The AI writes the questions, the English and Urdu clauses, the formalities, and legal notes for verification.
4. Automatic checks look for unknown placeholders and missing translations. Anything they find is sent back to the AI once to fix.
5. The result opens in the template builder as a **draft**. Nothing is published until you check it and click Publish.

AI can make legal mistakes. Read every clause, in both languages, before you publish.

### AI drafting for subscribers

In **Admin → AI connections**, switch on the categories where subscribers may use **Draft with AI**.

What the subscriber does:

1. Opens **All documents → Can't find it? Draft with AI**.
2. Describes the document, chooses English or Urdu, and confirms they understand it's an unreviewed AI draft.
3. Gets a document in **My documents**, with Word and PDF downloads. It's marked "AI-generated draft — not reviewed by a lawyer" on screen and in the file footer.
4. Can send it to their lawyer for review like any other document, including the lawyer's edits and comments.

Limits:

- They need a plan that covers the category.
- Each plan sets the monthly allowance. Failed attempts don't count, and the allowance resets on the 1st (Pakistan time).
- The AI is told to refuse requests that aren't for legal documents, or that are unlawful or deceptive. It is also told to leave blanks rather than invent names, CNIC numbers or amounts.
- Usage this month is shown in Admin → AI connections.
