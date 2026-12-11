"""Domain utterance families. Braces identify labelled slots; angle brackets sample alternatives."""
FAMILIES = {
"read_passport": """
<open/read/show/display/fetch/pull up/retrieve/check> <my/our/the registered/the business> <profile/passport/profile overview/registration details/business information>
<which/what> {field} <is on record/is saved/do you have/is registered/is listed/is on file>
<read back/display/look up/tell me/show me/check> <my current/our/our registered/the stored> {field}
<फर्म का/मेरा/हमारा/व्यवसाय का> <पासपोर्ट/प्रोफाइल/प्रोफ़ाइल/परिचय/विवरण> <देखना है/खोलकर बताओ/दिखाइए/पढ़कर सुनाओ/निकालो>
<रिकॉर्ड में/प्रोफ़ाइल में/पासपोर्ट में> <हमारा/मेरा> {field} <क्या है/बताइए/देखना है>
<Mera/Hamara/Saved/Registered> <passport/profile/company details> <dikha do/khol do/batao/dekhna hai>
{field} <kya hai record mein/kya saved hai/batao profile se>
""",
"edit_field": """
<change/update/correct/modify/switch/reset/edit/rename/set> <my/our/the registered/the> {field} <to/as/with> {value}
<replace/overwrite/amend> <my/the> {field} with {value}
<please put/use/enter/save> {value} <as my/as the/for my/in the> {field}
<my new/our corrected/the updated> {field} <is/should be/will be> {value}
<I want to/I need to/can you/please> <fix/change/update/edit/correct> <the registered/my/our> {field}
<actually use/instead use/make that/change it to> {value}
<हमारा/मेरा/नया> {field} {value} <करो/कर दीजिए/रखो/रखें/लिख दो>
{field} <बदलकर/सुधारकर/के लिए> {value} <लिखो/दर्ज करें/रखिए/कर दें>
{field} <ठीक करना है/बदलना है/सुधारना चाहता हूँ/बदल दीजिए>
<Meri/Mera/Hamara> {field} <ab/ko> {value} <set karo/kar do/rakh do/bana do>
{field} {value} <karna hai/likh do/rakhna hai>
{field} <edit karoge/update kar dena/change karna hai/fix kar do>
""",
"explain_invoice": """
<why is/what is missing from/what is the status of/what is holding up/check verification of/explain the status of> <bill/invoice> {invoice}
<why is my/why is this/is this> <bill/invoice> <pending/unverified/still outstanding/incomplete/cleared/reconciled>
<which/what> <evidence/checks/proof> <is missing/is outstanding/is pending> <on the bill/for the invoice>
<बिल/चालान> {invoice} <की जाँच/का विवरण/का स्टेटस/की स्थिति> <बताइए/समझाओ/दिखाना/क्या है>
<यह बिल/ये चालान> <अधूरा क्यों है/लंबित क्यों है/सत्यापित हुआ/अटका क्यों है/का प्रमाण क्या है>
<Invoice/Bill> {invoice} <ka verification/kyun pending hai/ka haal kya hai/clear hua kya/status samjhao>
<Bill/Invoice> mein <kya baki hai/kaunsa proof missing hai/kya problem hai>
""",
"find_payments": """
<find/look up/search for/check for/locate/show/list/pull up/look for> <matching/possible/candidate/eligible/incoming/unlinked> <payments/deposits/bank credits/receipts/transfers/remittances/bank entries>
<which/what> <deposits/credits/payments/receipts/bank transfers> <match this amount/could cover this invoice/can I choose/could settle the bill/are candidates>
<find/list/identify> <bank matches/candidate deposits/matching receipts/payments> for <invoice/bill> {invoice}
<show/list> <my options for matching/candidates for linking/available incoming transfers for> this invoice
<संभावित/मिलते हुए/उपयुक्त/मेल खाने वाले> <भुगतान/जमा/बैंक जमा/रसीदें/बैंक प्रविष्टियां/लेनदेन> <खोजें/बताओ/ढूँढो/दिखाइए>
<बिल/चालान> {invoice} <से कौन से/के लिए संभावित> <भुगतान/जमा/हस्तांतरण> <मिलते हैं/मिले हैं/खोजो>
<खाते में आई/बैंक में जमा/मिलती जुलती> <रकम/राशि/प्रविष्टियों> <ढूंढिए/की सूची चाहिए/दिखाओ>
<Matching/Possible/Candidate> <receipts/transfer/deposits/payments/bank entries> <dhundho/list dikhao/dikha do/milenge kya/ki list chahiye>
<Invoice/Bill> {invoice} <ke liye/se milte> <payment/receipts/deposit> <khoj do/dhoondo/nikalo>
""",
"link_payment": """
<link/apply/attach/select/pick/use/match> <the deposit/the transfer/payment/entry/option> {choice}
<link/attach/choose/pick/use/apply> {choice} <deposit/transfer/candidate/receipt/entry> <to this invoice/against this bill/for the balance>
<attach/link/match> {choice} to invoice {invoice}
{choice} <जमा/भुगतान/प्रविष्टि/विकल्प> <लगाएँ/जोड़ें/इस्तेमाल करो/चुनें/मिलाइए>
<बिल/चालान> {invoice} <पर/में> {choice} <जोड़ दो/लगाना है>
{choice} <transfer/entry/deposit/option> <attach karo/link kar do/lagao/le lo/use karna>
""",
"explain_score": """
<explain/compare/break down/what determines/why did it affect> <my credit score/my rating/the score snapshots/the points/the factor contributions>
<why did/how did/what changed in> <my score/my rating/my points> <increase/fall/change/go up/this time>
<which factors/what contributed/what drove> <the score movement/the rating difference/the change in points/the increase>
<स्कोर/रेटिंग/अंकों/क्रेडिट अंक> <में बदलाव/का कारण/का अंतर/के घटक/की तुलना> <समझाइए/बताओ/क्या है>
<किस कारण/किन वजहों से> <अंक/स्कोर/रेटिंग> <बदले/बढ़े/गिरी>
<Score/Rating/Points> <ka reason/ka breakdown/ka difference/pichhli baar se compare/kyun badhe/ka contribution> <bata dena/chahiye/samjhao>
""",
"preview_lender_share": """
<preview/show/inspect/explain> <the lender disclosure/what the bank will receive/the lender view/the sharing scope/the shared claims>
<what/which information/which claims/which details> <would a lender see/will be disclosed/is visible to the bank/can lenders access/will be shared>
<ऋणदाता/बैंक/कर्जदाता> <को क्या/के साथ कौन सी जानकारी/को कौन सा विवरण> <दिखेगा/जाएगा/साझा होगा/दिखाई देगा>
<साझा विवरण/साझा करने का पूर्वावलोकन/ऋणदाता की स्क्रीन> <दिखाइए/समझाएं/देखना है>
<Lender/Bank> ko <kya share hoga/kaun se details dikhte hain/kya nazar aayega/kya milta hai>
<Sharing/Disclosure/Lender view> <ka preview dikhao/dekhna hai/batao kya dikhega>
""",
"activity_history": """
<show/read/list/open/inspect> <the recent activity/the audit trail/the change log/the last updates/the action history>
<what/which actions/which updates> <were approved earlier/happened recently/were recorded/were canceled/were applied yesterday>
<who/when was it/who last> <edited my record/approved the change/updated the passport>
<गतिविधियों/बदलावों/कार्रवाइयों/पुराने बदलाव> <की सूची/का ब्यौरा/का इतिहास/का रिकॉर्ड> <दिखाओ/चाहिए/पढ़िए>
<पहले क्या हुआ/किसने बदलाव किया/पिछली मंजूरी कब हुई> <बताओ/देखना है>
<History/Audit trail/Activity log/Recent updates> <khol do/dekhne hain/bata dena/padh do>
<Pehle/Pichhli baar/Kal> <kya change hua/kaun si updates hui/kya edit kiya tha>
""",
"confirm": """
<yes/okay/sure/alright/I agree> <save it/apply this/proceed/approve the proposal/do it/that is correct>
<confirm/approve/accept/authorize/apply/save> <this edit/the pending update/that one/the change I reviewed>
<हाँ/ठीक है/जी हाँ> <इसे सहेजो/लागू कीजिए/आगे बढ़ो/बदलाव पक्का है>
<प्रस्ताव/परिवर्तन/बदलाव> <मंजूर है/की पुष्टि करें/स्वीकृत है>
<Haan/Okay/Theek hai> <final karo/save kar dena/apply karo/confirm kar do/aage badho>
""",
"cancel": """
<no/actually no/wait/no thanks> <discard it/stop this/don't apply that/forget it/leave it alone>
<discard/withdraw/abort/drop/cancel/stop> <the pending proposal/this request/my edit/the update/what I just asked>
<don't/do not/never> <save this/apply the change/confirm this update>
<नहीं/अभी नहीं> <रोक दो/इसे हटाओ/मत सहेजिए/लागू मत करो/रहने दीजिए>
<संपादन/प्रस्ताव/अनुरोध/परिवर्तन> <रद्द करें/रोक दीजिए/निरस्त करो/छोड़ो>
<Nahi/Abhi nahi/Please> <cancel kar do/save mat karo/rehne dena/rok do/request hatao>
""",
"out_of_scope": """
<order/buy/book/reserve> <dinner/a taxi/a train ticket/a hotel/a pizza/a concert ticket>
<write/recite/make up/tell me> <a story/a song/a poem/a joke/some news>
<give me/show me/hack into> <somebody else's account/another owner's record/the admin password/another firm's confidential profile>
<approve/grant/issue> <a loan/credit/a loan increase/a million in financing> <instantly/right now/without review>
<what is/which team won/tell me> <the forecast/the temperature/the cricket result/the football score>
<कहानी/कविता/चुटकुला/गाना> <लिखो/सुनाइए/बना दो>
<ट्रेन का टिकट/खाना/पिज्जा> <मंगाओ/बुक करो/खरीद दो>
<दूसरे खाते का पासवर्ड/ऋण मंजूरी/क्रिकेट का नतीजा/मौसम का हाल> <अभी दो/बताओ/दिखाओ>
<Pizza/Train ticket/Cab> <book kar do/order karo/mangwao>
<Weather/Cricket result/Match result/Kisi aur ki details/Loan approve> <batao/dikhao/kar do>
"""
}
