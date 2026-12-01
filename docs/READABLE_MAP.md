# Readable checklist map

Each checklist step shows a short action line and two or three points before its details. This file puts every
action line and point next to the existing sentence it restates, so a reader can check that nothing new was added.

- Field `official`: the text from the official page. `suggestion`: our own advice. `contact`: who to contact.
  `links`: the names of the services in a step with one official page per service.
- Lines that restate a `suggestion` are our advice, not an official source. Steps without any official source:
  `upi-phonepe`, `upi-other`, `crypto-online`, `sub-other`.
- `Shown as` is the label the line gets on screen. A line is `official` only when the sentence it restates is in
  "From the official page" (or names the services that have their own official page). Lines from `suggestion`
  and `contact` are shown as "Our suggestion". One exception: the `bank-other` action restates the contact line
  "The branch of each bank", and the official page itself says "A claim can be lodged at any branch of the bank."
  So it is shown as `official`.
- The full text of each step is unchanged and stays under "Details and source". A test checks that every quote
  below is still word for word in that step's file.

## death-certificate-register

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Report the death to the local registrar within 21 days | official | official | A death should be reported to the local registrar for registration within 21 days. |
| Point: There is no fee to register within 21 days. | official | official | There is no fee to register it within 21 days. |
| Point: One copy of the certificate is free; more copies cost a fee. | official | official | One copy of the certificate is free; more copies cost a fee. |
| Point: Most steps on this list need a copy of the death certificate. | suggestion | suggestion | Most steps on this list need a copy of the death certificate. |

## sim-airtel

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Ask at an Airtel store what it accepts | suggestion | suggestion | So ask at an Airtel store what it accepts, whether to close the number or keep it in the family, and which papers to bring. |
| Point: Ask whether to close the number or keep it in the family. | suggestion | suggestion | So ask at an Airtel store what it accepts, whether to close the number or keep it in the family, and which papers to bring. |
| Point: Ask which papers to bring. | suggestion | suggestion | So ask at an Airtel store what it accepts, whether to close the number or keep it in the family, and which papers to bring. |

## sim-bsnl

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Ask at a BSNL customer service centre about the number | suggestion | suggestion | Ask at a BSNL customer service centre how to close the number or keep it in the family, and which papers to bring. |
| Point: Ask how to close the number or keep it in the family. | suggestion | suggestion | Ask at a BSNL customer service centre how to close the number or keep it in the family, and which papers to bring. |
| Point: Ask which papers to bring. | suggestion | suggestion | Ask at a BSNL customer service centre how to close the number or keep it in the family, and which papers to bring. |

## sim-jio

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Go to a Jio store about the number | contact | suggestion | A Jio store |
| Point: The number can move to a blood relative or legal heir. | official | official | Jio allows the number to move to a blood relative or legal heir, with the death certificate and a new customer form. |
| Point: Take the death certificate and a new customer form. | official | official | Jio allows the number to move to a blood relative or legal heir, with the death certificate and a new customer form. |
| Point: Service may stop if unused or unpaid 90 days in a row. | official | official | Service may stop if the SIM is not used or not paid for 90 days in a row. |

## sim-vi

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Go to a Vi store to take over the number | official | suggestion | A blood relative or legal heir can take over the number at a Vi store. |
| Point: A blood relative or legal heir can take over the number. | official | official | A blood relative or legal heir can take over the number at a Vi store. |
| Point: Take the death certificate and proof of relationship or legal heir certificate. | official | official | Take the death certificate, proof of relationship or a legal heir certificate, your own ID and address proof, and Vi's transfer of ownership form. |
| Point: Also take your ID, address proof and Vi's transfer of ownership form. | official | official | Take the death certificate, proof of relationship or a legal heir certificate, your own ID and address proof, and Vi's transfer of ownership form. |

## sim-other

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Check which company the number is with | suggestion | suggestion | Check which company the number is with. |
| Point: Then ask at its store how to close the number. | suggestion | suggestion | Then ask at its store how to close the number or keep it in the family. |
| Point: Or ask how to keep it in the family. | suggestion | suggestion | Then ask at its store how to close the number or keep it in the family. |

## upi-gpay

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Use Google's deceased user request form | contact | suggestion | Google, through its deceased user request form |
| Point: Google can work with immediate family to close the account. | official | official | Google can work with immediate family to close the Google account of a person who died. |
| Point: Also: an option to ask for funds held in that Google account. | official | official | It also has an option to ask for funds held in that Google account. |
| Point: UPI money stays in the linked bank account, so tell the bank. | suggestion | suggestion | UPI money stays in the linked bank account, not with Google, so also tell the bank. |

## upi-paytm

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Contact Paytm support and tell them about the death | suggestion | suggestion | Contact Paytm support, tell them about the death, and ask which papers they need. |
| Point: Ask which papers they need. | suggestion | suggestion | Contact Paytm support, tell them about the death, and ask which papers they need. |
| Point: Ask how the family can claim money in a Paytm wallet. | suggestion | suggestion | If they had money in a Paytm wallet, ask how the family can claim it. |

## upi-phonepe

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Contact PhonePe support and tell them about the death | suggestion | suggestion | Contact PhonePe support, tell them about the death, and ask which papers they need. |
| Point: Ask which papers they need. | suggestion | suggestion | Contact PhonePe support, tell them about the death, and ask which papers they need. |
| Point: The money itself is in the linked bank account. | suggestion | suggestion | The money itself is in the linked bank account, so the bank step matters most. |

## upi-other

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Contact each app's support team | suggestion | suggestion | Contact each app's support team, tell them about the death, and ask which papers they need. |
| Point: Tell them about the death. | suggestion | suggestion | Contact each app's support team, tell them about the death, and ask which papers they need. |
| Point: Ask which papers they need. | suggestion | suggestion | Contact each app's support team, tell them about the death, and ask which papers they need. |

## bank-axis

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Make a death claim with Axis Bank | official | suggestion | Axis Bank asks for its death claim form, the death certificate and the nominee's or survivor's ID document. |
| Point: Go to their Axis Bank branch. | contact | suggestion | Their Axis Bank branch |
| Point: The papers depend on the nominee, joint holder and amount. | official | official | The papers are different when there is no nominee or joint holder, and above Rs. 15 lakh. |

## bank-bob

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Make a claim with Bank of Baroda | official | suggestion | With a nominee, the nominee signs the claim form (Annex I-A). |
| Point: Go to their Bank of Baroda branch. | contact | suggestion | Their Bank of Baroda branch |
| Point: The papers needed depend on whether there is a nominee. | official | official | The papers needed depend on whether there is a nominee. |
| Point: With a nominee, the nominee signs the claim form (Annex I-A). | official | official | With a nominee, the nominee signs the claim form (Annex I-A). |

## bank-canara

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Submit the claim online or at the Canara Bank branch | official | official | You can submit the claim on Canara Bank's online death claim portal, or give the documents to the branch, which enters them for you. |
| Point: The branch can enter the documents for you. | official | official | You can submit the claim on Canara Bank's online death claim portal, or give the documents to the branch, which enters them for you. |
| Point: Original documents go to the branch before the money is paid. | official | official | The original documents go to the branch before the money is paid. |

## bank-hdfc

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Make a claim at their HDFC Bank branch | contact | suggestion | Their HDFC Bank branch |
| Point: A nominee needs the claim form, death certificate and own ID. | official | official | A nominee needs the claim form (Annex I-A), the death certificate and their own ID document. |
| Point: The papers are different when there is no nominee. | official | official | The papers are different when there is no nominee. |

## bank-icici

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Download the claim forms from ICICI Bank's page | official | official | ICICI Bank's page has the claim forms to download. |
| Point: Contact their ICICI Bank branch. | contact | suggestion | Their ICICI Bank branch |
| Point: The papers depend on whether there is a nominee. | official | official | The papers needed depend on whether there is a nominee, and, when there is none, on the amount. |
| Point: With no nominee, they also depend on the amount. | official | official | The papers needed depend on whether there is a nominee, and, when there is none, on the amount. |

## bank-kotak

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Download the claim form from Kotak's page | official | official | Download the claim form from Kotak's page. |
| Point: Hand in the documents at their Kotak branch. | official | suggestion | When you hand in documents at the branch, collect the Service Request number so you can track the claim. |
| Point: Collect the Service Request number to track the claim. | official | official | When you hand in documents at the branch, collect the Service Request number so you can track the claim. |

## bank-pnb

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Start the claim on PNB's portal or at any PNB branch | official | official | You can start the claim on PNB's Death Claim Settlement Portal, or at any PNB branch. |
| Point: The portal is the Death Claim Settlement Portal. | official | official | You can start the claim on PNB's Death Claim Settlement Portal, or at any PNB branch. |
| Point: The claim forms are on the same page. | official | official | The claim forms are on the same page. |

## bank-sbi

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Lodge the claim at any SBI branch or online | official | official | You can lodge the claim at any SBI branch or online, and get an acknowledgment. |
| Point: Get an acknowledgment of the claim. | official | official | You can lodge the claim at any SBI branch or online, and get an acknowledgment. |
| Point: SBI's deceased settlement page has the claim forms. | official | official | SBI's deceased settlement page has the claim forms. |

## bank-other

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Lodge a claim at a branch of each bank | contact | official | The branch of each bank |
| Point: Any branch of the bank can take the claim. | official | official | A claim can be lodged at any branch of the bank. |
| Point: With all papers, the bank should settle within 15 calendar days. | official | official | Once a bank has all the papers, RBI directions say it should settle a deposit claim within 15 calendar days. |

## bank-find

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Look for passbooks, cheque books and bank letters | suggestion | suggestion | Look for passbooks, cheque books, bank letters and bank messages on their phone. |
| Point: Check bank messages on their phone too. | suggestion | suggestion | Look for passbooks, cheque books, bank letters and bank messages on their phone. |
| Point: Search RBI's UDGAM portal for unclaimed deposits. | official | official | RBI's UDGAM portal lets a registered user search for unclaimed deposits at many banks in one place. |
| Point: Then tell each bank about the death. | suggestion | suggestion | Then tell each bank about the death. |

## crypto-online

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Do not log in to their accounts | suggestion | suggestion | Do not log in to their accounts. |
| Point: List the apps, emails and papers that mention them. | suggestion | suggestion | Make a list of the apps, emails and papers that mention them, and talk to a professional before anything is moved. |
| Point: Talk to a professional before anything is moved. | suggestion | suggestion | Make a list of the apps, emails and papers that mention them, and talk to a professional before anything is moved. |

## epfo-claim

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: File a death claim with EPFO | official | suggestion | The EPFO website has a "File Death Claim" option that leads to its member portal. |
| Point: Eligible nominees can claim after a member dies. | official | official | After a member dies, eligible nominees can claim from EPFO. |
| Point: Use the "File Death Claim" option on the EPFO website. | official | official | The EPFO website has a "File Death Claim" option that leads to its member portal. |
| Point: Their last employer's HR team may be able to help. | suggestion | suggestion | Their last employer's HR team may be able to help with the claim. |

## family-pension

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Apply for family pension in Form 14 | official | official | The family applies for family pension in Form 14 with a copy of the death certificate: to the bank that pays the pension if the amount is in the pension order, otherwise to the Head of Office. |
| Point: Add a copy of the death certificate. | official | official | The family applies for family pension in Form 14 with a copy of the death certificate: to the bank that pays the pension if the amount is in the pension order, otherwise to the Head of Office. |
| Point: If the pension order has the amount, apply to the paying bank. | official | official | The family applies for family pension in Form 14 with a copy of the death certificate: to the bank that pays the pension if the amount is in the pension order, otherwise to the Head of Office. |
| Point: Otherwise, apply to the Head of Office. | official | official | The family applies for family pension in Form 14 with a copy of the death certificate: to the bank that pays the pension if the amount is in the pension order, otherwise to the Head of Office. |

## health-insurance

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Tell the insurer about the death | suggestion | suggestion | Tell the insurer about the death. |
| Point: If the policyholder died, the claim money goes to the nominee. | official | official | If the policyholder dies, the claim money is paid to the nominee. |
| Point: If others are on the same policy, ask how their cover continues. | suggestion | suggestion | If others in the family are on the same policy, ask how their cover continues. |

## life-insurance

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Tell the insurance company as early as possible | official | official | Tell the insurance company as early as possible. |
| Point: It will ask for a filled claim form. | official | official | It will then ask for a filled claim form, the death certificate and the policy document. |
| Point: It will also ask for the death certificate and the policy document. | official | official | It will then ask for a filled claim form, the death certificate and the policy document. |

## vehicle

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Tell the RTO within 30 days to keep using the vehicle | official | official | To keep using the vehicle, tell the RTO within 30 days about the death and that you plan to use it. |
| Point: Within three months, use Form 31 to move it into your name. | official | official | Then apply with Form 31 within three months to move it into your name. |
| Point: Some states ask for more papers. | official | official | Some states ask for more papers, such as a declaration by all the legal heirs. |
| Point: Also tell the vehicle insurer. | suggestion | suggestion | Also tell the vehicle insurer. |

## loans-cards

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Tell each card company and lender about the death | suggestion | suggestion | Tell each card company and lender about the death and ask how they handle the dues. |
| Point: Ask how they handle the dues. | suggestion | suggestion | Tell each card company and lender about the death and ask how they handle the dues. |
| Point: Card companies must state how they recover dues after a death. | official | official | Card companies must state in their Most Important Terms how they recover dues after a cardholder dies. |

## online-facebook

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Ask Facebook to make the profile a memorial account | official | official | You can ask Facebook to turn the profile into a memorial account. |
| Point: Use Facebook's help centre. | contact | suggestion | Facebook, through its help centre |
| Point: Facebook acts after it gets a valid request about the death. | official | official | Facebook does this after it gets a valid request about the death. |

## online-google

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Use Google's deceased user request form | contact | suggestion | Google, through its deceased user request form |
| Point: Google can work with immediate family to close the account. | official | official | Google can work with immediate family to close the account of a person who died, and may share some of its data. |
| Point: Google may share some data, but cannot give out passwords. | official | official | and may share some of its data. Google cannot give out passwords. |

## online-other

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Look in each service's help pages for what to do | suggestion | suggestion | Look in its help pages for what to do after a death. |
| Point: Each service has its own steps. | suggestion | suggestion | Each service has its own steps. |
| Point: Details cover Microsoft, Apple, Instagram, X and LinkedIn. | links | official | Microsoft (Outlook, OneDrive), Apple, Instagram, X, LinkedIn |

## sub-amazon

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Contact Amazon customer service about the account | contact | suggestion | Amazon customer service |
| Point: Save any photos or files you want to keep first. | suggestion | suggestion | Save any photos or files you want to keep before asking for closure. |
| Point: Closing the account is permanent and deletes its content. | official | official | Closing the account is permanent and deletes content like photos, music and books. |
| Point: Without sign-in, Amazon asks for the death certificate and a declaration. | official | official | If you cannot sign in with the account's email, Amazon asks for a copy of the death certificate and a declaration form showing you have authority. |

## sub-netflix

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Cancel the Netflix membership | official | suggestion | If you have access to the account, use the Cancel Membership link on the Account page. |
| Point: With access, use the Cancel Membership link on the Account page. | official | official | If you have access to the account, use the Cancel Membership link on the Account page. |
| Point: Without access, contact Netflix with the account email or phone. | official | official | If not, contact Netflix with the account email or phone number and the full payment details. |
| Point: Give the full payment details too. | official | official | If not, contact Netflix with the account email or phone number and the full payment details. |

## sub-other

| On screen | Field | Shown as | Existing sentence it restates |
| --- | --- | --- | --- |
| Action: Cancel their regular payments | suggestion | suggestion | Then cancel each one with the company. |
| Point: Look at bank and card statements for regular payments. | suggestion | suggestion | Look at bank and card statements for regular payments. |
| Point: Then cancel each one with the company. | suggestion | suggestion | Then cancel each one with the company. |
