# Readable help pages map

Each help page opens with an "In short" box of two or three points. This file puts every point next to the existing
sentence on that page that it restates, so a reader can check that nothing new was added. It works like
docs/READABLE_MAP.md does for the checklist.

- Field `official`: a point under "What the official sources say". `suggestion`: a point under "What families often
  do next", which is our own advice. `opening`: the page's own intro, which is our text.
- `Shown as` is the label on screen: "From the official page" or "Our suggestion". A point is `official` only when
  the sentence it restates is official text.
- The full text of each page is unchanged and stays in its sections. A test checks that every quote below is still
  word for word on that page.

## death-abroad

| In short | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Bringing the body back needs registration at the Indian embassy or consulate. | official | official | The death must be registered at the Indian embassy or consulate in that country before the body can be brought back to India. |
| These steps can differ from country to country. | official | official | These steps can differ from country to country. |
| Contact the Indian embassy or consulate in that country first. | suggestion | suggestion | Contact the Indian embassy or consulate in that country first. |

## joint-account

| In short | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| The survivor receives the money as trustee (holder) of the legal heirs. | official | official | The survivor receives the money as a trustee of the legal heirs, which means they hold it for the heirs. |
| The nominee's right starts only after all the account holders have died. | official | official | In a joint account, the nominee's right starts only after all the account holders have died. |
| Tell the bank about the death before anyone uses the account. | suggestion | suggestion | Tell the bank about the death before anyone uses the account. |

## legal-heir-and-succession

| In short | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| No nominee: a bank can accept a competent authority's legal heir certificate. | official | official | When there is no nominee, a bank can accept a legal heir certificate issued by a competent authority. |
| Which office issues it is different in each state. | official | official | Which office issues it is different in each state. |
| Ask each bank or insurer which paper they accept before applying. | suggestion | suggestion | Ask each bank or insurer which paper they will accept before you apply for one. |

## no-death-certificate

| In short | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| A death should be reported for registration within 21 days. | official | official | A death should be reported for registration within 21 days. |
| After 21 days, late registration rules apply. See below. | opening | suggestion | Late registration is still possible. |
| Ask the registrar what applies to you, the papers and the fee. | suggestion | suggestion | Ask the registrar which of these applies to you, what papers they need, and what the fee is. |

## no-nominee

| In short | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| The nominee receives the money as a trustee of the legal heirs. | official | official | The nominee receives the money as a trustee of the legal heirs, which means they hold it for the heirs. |
| The bank should settle within 15 calendar days of getting all papers. | official | official | The bank should settle the claim within 15 calendar days of getting all the papers it needs. |
| Ask for the claim form and list of papers. | suggestion | suggestion | Ask the bank or insurer for its claim form and list of papers. |

## police-case

| In short | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| The report goes to the District or Sub-divisional Magistrate within 24 hours. | official | official | The report goes to the District or Sub-divisional Magistrate within 24 hours. |
| For LIC's accident benefit, papers like the FIR are normally asked for. | official | official | For LIC's accident benefit, papers like the FIR and the post-mortem report are normally asked for. |
| Ask the police station how to get the FIR and reports. | suggestion | suggestion | Ask the police station handling the case how to get copies of the FIR, the police report on the cause of death and the post-mortem report. |

## Points read against the official page itself

These two points are not the page's exact words, so they were read against the source before keeping them as
`official`:

- joint-account, "The survivor receives the money as trustee (holder) of the legal heirs." RBI Directions 2025,
  para 8 covers accounts "opened with survivorship clause" and says, in (iii), that the "nominee(s)/ survivor(s)"
  receive the payment "as a trustee of the legal heirs of the deceased depositor(s)". "(holder)" is the plain
  meaning the page already gives: "they hold it for the heirs".
- death-abroad, "Bringing the body back needs registration at the Indian embassy or consulate." MEA, Transfer of
  mortal remains: "For the purpose of bringing back the mortal remains of an Indian national, registration of death
  at the concerned Indian Mission/Post is necessary".
