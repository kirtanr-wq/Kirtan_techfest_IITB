# CASCADE — BharatGen Param 2 Multilingual Compatibility Audit Report

- **Generated at:** 2026-12-17T14:57:43.985Z
- **Endpoint host:** api-3cf4b59f.bharatgen.com
- **Model ID:** param2-embedding
- **Infrastructure node profiles:** 2048d live English embeddings (freshly fetched in 1283 ms, no cache)

## A. Overall Results

- **Param 2 API acceptance: 23/23 languages**
- **Semantic matching: 23/23 languages**
- **CASCADE end-to-end: 21/23 languages**

| Metric | Value |
| --- | ---: |
| Total languages tested | 23 |
| Live Param 2 API accepted (2048d finite vectors) | 23/23 |
| Live Param 2 API failed | 0/23 |
| Semantic matching passed (7 concepts) | 23/23 |
| Cross-language matching passed (vs English profiles) | 23/23 |
| CASCADE End-to-End integration passed | 21/23 |
| Overall 7-concept Rank-1 accuracy (161 live queries) | 95.0% |
| Overall 7-concept Top-3 recall (161 live queries) | 99.4% |
| Average Phase 1 live latency | 160 ms |

### Passing Criteria
- **Live API Acceptance:** Fresh live HTTP 200 response from param2_live with 2048 finite non-zero floats (no cache, no lexical fallback).
- **Semantic Matching:** Live 7-concept retrieval against English infrastructure node profiles achieving >= 4/7 Rank-1 and >= 5/7 Top-3 recall.
- **CASCADE End-to-End:** Live POST /api/field/analyze returns param2_live (2048d), identifies expected node at Rank-1, connects to Navapur dependency graph, and executes deterministic cascade simulation.

### Phase 3 Cross-Language Spotlight (Native Script → English Infrastructure Profiles)

| Language Pair | Rank-1 | Top-3 | Mean Same-Concept Sim to EN | Status |
| --- | ---: | ---: | ---: | --- |
| Gujarati → English | 7/7 | 7/7 | 0.914 | PASS |
| Hindi → English | 7/7 | 7/7 | 0.920 | PASS |
| Tamil → English | 7/7 | 7/7 | 0.907 | PASS |

## B. Language-by-Language Table (All 23 Languages)

| # | Language | Native-Script Test Input | Live API | HTTP | Dim | Latency | Top Match (Phase 4) | 7-Concept R@1 / R@3 | Cross-Lang Sim | E2E Status |
| ---: | --- | --- | --- | ---: | ---: | ---: | --- | ---: | ---: | --- |
| 1 | English (English) | The central water pumping station near the civil hospital has failed and potable water pressure has collapsed. | param2_live | 200 | 2048 | 214 ms | P-04 (0.738) ✓ | 7/7 · 7/7 | 1.000 | PASS |
| 2 | Assamese (অসমীয়া) | অসামৰিক চিকিৎসালয়ৰ ওচৰৰ কেন্দ্ৰীয় পানী পাম্পিং ষ্টেচন বিকল হৈ পানীৰ চাপ কমি গৈছে। | param2_live | 200 | 2048 | 157 ms | P-04 (0.706) ✓ | 7/7 · 7/7 | 0.910 | PASS |
| 3 | Bengali (বাংলা) | সিভিল হাসপাতালের কাছে কেন্দ্রীয় জল পাম্পিং স্টেশন বিকল হওয়ায় পানীয় জলের চাপ কমে গেছে। | param2_live | 200 | 2048 | 156 ms | P-04 (0.686) ✓ | 7/7 · 7/7 | 0.925 | PASS |
| 4 | Bodo (बड़ो) | मिरु हस्पिटाल खाथियाव थानाय दै पाम्पिं स्टेसन गाज्रि जाबाय आरो दैनि प्रेसार खम जादों। | param2_live | 200 | 2048 | 138 ms | P-04 (0.687) ✓ | 7/7 · 7/7 | 0.890 | PASS |
| 5 | Dogri (डोगरी) | सिविल अस्पताल नेड़े केंद्रीय पानी पंपिंग स्टेशन खराब होई गेआ ऐ ते पानी दा दबाव घटी गेआ ऐ। | param2_live | 200 | 2048 | 136 ms | P-04 (0.697) ✓ | 7/7 · 7/7 | 0.921 | PASS |
| 6 | Gujarati (ગુજરાતી) | સિવિલ હોસ્પિટલ પાસેનું મધ્ય પાણીનું પમ્પિંગ સ્ટેશન બંધ પડી જતા પીવાના પાણીનું દબાણ ઘટી ગયું છે. | param2_live | 200 | 2048 | 330 ms | P-04 (0.696) ✓ | 7/7 · 7/7 | 0.914 | PASS |
| 7 | Hindi (हिन्दी) | सिविल अस्पताल के पास केंद्रीय पानी का पंपिंग स्टेशन बंद हो गया है और पेयजल का दबाव गिर गया है। | param2_live | 200 | 2048 | 165 ms | P-04 (0.695) ✓ | 7/7 · 7/7 | 0.920 | PASS |
| 8 | Kannada (ಕನ್ನಡ) | ಸಿವಿಲ್ ಆಸ್ಪತ್ರೆಯ ಹತ್ತಿರದ ಕೇಂದ್ರ ನೀರಿನ ಪಂಪಿಂಗ್ ಸ್ಟೇಷನ್ ವಿಫಲವಾಗಿ ಕುಡಿಯುವ ನೀರಿನ ಒತ್ತಡ ಕುಸಿದಿದೆ. | param2_live | 200 | 2048 | 137 ms | P-04 (0.697) ✓ | 7/7 · 7/7 | 0.919 | PASS |
| 9 | Kashmiri (كٲشُر) | سِوِل ہسپتالس نَزدیٖک مَرکَزی آبٕک پمپنگ سٹیشن خراب گومُت چھُ تہٕ آبُک دباو کَم گومُت چھُ۔ | param2_live | 200 | 2048 | 151 ms | H-03 (0.671) Top-3 | 5/7 · 7/7 | 0.863 | MISSED R1 |
| 10 | Konkani (कोंकणी) | सिव्हिल आस्पताला लागीं आशिल्लें केंद्रीय उदकाचें पंपिंग स्टेशन बंद पडलें आनी उदकाचो दाब कमी जाला। | param2_live | 200 | 2048 | 143 ms | P-04 (0.656) ✓ | 7/7 · 7/7 | 0.907 | PASS |
| 11 | Maithili (मैथिली) | सिविल अस्पताल लग केंद्रीय पानिक पंपिंग स्टेशन बंद भऽ गेल अछि आ पानिक दबाव कम भऽ गेल अछि। | param2_live | 200 | 2048 | 138 ms | P-04 (0.700) ✓ | 7/7 · 7/7 | 0.920 | PASS |
| 12 | Malayalam (മലയാളം) | സിവിൽ ആശുപത്രിക്ക് സമീപമുള്ള കേന്ദ്ര ജല പമ്പിംഗ് സ്റ്റേഷൻ തകരാറിലായതിനാൽ കുടിവെള്ള സമ്മർദ്ദം കുറഞ്ഞു. | param2_live | 200 | 2048 | 257 ms | P-04 (0.673) ✓ | 7/7 · 7/7 | 0.910 | PASS |
| 13 | Manipuri (ꯃꯩꯇꯩꯂꯣꯟ) | ꯁꯤꯚꯤꯜ ꯍꯣꯁ꯭ꯄꯤꯇꯥꯜ ꯃꯅꯥꯛꯇꯥ ꯂꯩꯕꯥ ꯁꯦꯟꯇ꯭ꯔꯦꯜ ꯏꯁꯤꯡ ꯄꯝꯄꯤꯡ ꯁ꯭ꯇꯦꯁꯟ ꯀꯥꯏꯔꯦ ꯑꯃꯁꯨꯡ ꯏꯁꯤꯡꯒꯤ ꯄ꯭ꯔꯦꯁꯔ ꯍꯟꯊꯔꯦ꯫ | param2_live | 200 | 2048 | 136 ms | P-04 (0.573) ✓ | 5/7 · 6/7 | 0.626 | PASS |
| 14 | Marathi (मराठी) | सिव्हिल रुग्णालयाजवळील मध्यवर्ती पाणी पंपिंग स्टेशन बंद पडल्याने पिण्याच्या पाण्याचा दाब कमी झाला आहे. | param2_live | 200 | 2048 | 141 ms | P-04 (0.691) ✓ | 7/7 · 7/7 | 0.898 | PASS |
| 15 | Nepali (नेपाली) | सिविल अस्पताल नजिकको केन्द्रीय पानी पम्पिङ स्टेसन बन्द भएकाले खानेपानीको चाप घटेको छ। | param2_live | 200 | 2048 | 142 ms | P-04 (0.677) ✓ | 7/7 · 7/7 | 0.916 | PASS |
| 16 | Odia (ଓଡ଼ିଆ) | ସିଭିଲ୍ ହସ୍ପିଟାଲ୍ ନିକଟସ୍ଥ କେନ୍ଦ୍ରୀୟ ଜଳ ପମ୍ପିଂ ଷ୍ଟେସନ୍ ଅଚଳ ହୋଇଯିବାରୁ ପାନୀୟ ଜଳର ଚାପ କମିଯାଇଛି। | param2_live | 200 | 2048 | 134 ms | P-04 (0.695) ✓ | 7/7 · 7/7 | 0.916 | PASS |
| 17 | Punjabi (ਪੰਜਾਬੀ) | ਸਿਵਲ ਹਸਪਤਾਲ ਨੇੜੇ ਕੇਂਦਰੀ ਪਾਣੀ ਪੰਪਿੰਗ ਸਟੇਸ਼ਨ ਬੰਦ ਹੋਣ ਕਾਰਨ ਪੀਣ ਵਾਲੇ ਪਾਣੀ ਦਾ ਦਬਾਅ ਘਟ ਗਿਆ ਹੈ। | param2_live | 200 | 2048 | 139 ms | P-04 (0.682) ✓ | 7/7 · 7/7 | 0.917 | PASS |
| 18 | Sanskrit (संस्कृतम्) | नागरिकचिकित्सालयस्य समीपे स्थितं केन्द्रीयं जल-उत्क्षेपण-केन्द्रं निष्क्रियं जातं जलचापश्च न्यूनः अस्ति। | param2_live | 200 | 2048 | 165 ms | P-04 (0.717) ✓ | 5/7 · 7/7 | 0.875 | PASS |
| 19 | Santali (ᱥᱟᱱᱛᱟᱲᱤ) | ᱥᱤᱵᱷᱤᱞ ᱦᱟᱥᱯᱟᱛᱟᱞ ᱥᱩᱨ ᱨᱮᱱᱟᱜ ᱛᱟᱞᱟ ᱫᱟᱜ ᱯᱟᱢᱯᱤᱝ ᱥᱴᱮᱥᱚᱱ ᱵᱚᱱᱫᱚ ᱮᱱᱟ ᱟᱨ ᱫᱟᱜ ᱨᱮᱱᱟᱜ ᱯᱨᱮᱥᱟᱨ ᱠᱚᱢ ᱮᱱᱟ᱾ | param2_live | 200 | 2048 | 139 ms | P-04 (0.705) ✓ | 7/7 · 7/7 | 0.845 | PASS |
| 20 | Sindhi (سنڌي) | سول اسپتال ويجهو مرڪزي پاڻي جي پمپنگ اسٽيشن بند ٿي وئي آهي ۽ پيئڻ جي پاڻي جو دٻاءُ گهٽجي ويو آهي. | param2_live | 200 | 2048 | 147 ms | H-03 (0.647) Top-3 | 5/7 · 7/7 | 0.819 | MISSED R1 |
| 21 | Tamil (தமிழ்) | சிவில் மருத்துவமனை அருகே உள்ள மத்திய குடிநீர் பம்பிங் நிலையம் செயலிழந்து குடிநீர் அழுத்தம் குறைந்துள்ளது. | param2_live | 200 | 2048 | 132 ms | P-04 (0.691) ✓ | 7/7 · 7/7 | 0.907 | PASS |
| 22 | Telugu (తెలుగు) | సివిల్ ఆసుపత్రి సమీపంలోని కేంద్ర నీటి పంపింగ్ స్టేషన్ విఫలమై తాగునీటి ఒత్తిడి పడిపోయింది. | param2_live | 200 | 2048 | 147 ms | P-04 (0.677) ✓ | 7/7 · 7/7 | 0.914 | PASS |
| 23 | Urdu (اردو) | سول اسپتال کے قریب مرکزی پانی کا پمپنگ اسٹیشن خراب ہو گیا ہے اور پینے کے پانی کا دباؤ گر گیا ہے۔ | param2_live | 200 | 2048 | 139 ms | P-04 (0.658) ✓ | 7/7 · 7/7 | 0.905 | PASS |

## C. Final Summary

- **Successfully supported languages (21):** English, Assamese, Bengali, Bodo, Dogri, Gujarati, Hindi, Kannada, Konkani, Maithili, Malayalam, Manipuri, Marathi, Nepali, Odia, Punjabi, Sanskrit, Santali, Tamil, Telugu, Urdu
- **Partially supported languages (2):** Kashmiri, Sindhi
- **Failed languages (0):** None

### Exact Failure Reasons
- **Kashmiri** (Phase 4 (CASCADE E2E)): Expected P-04 (Central Water Pumping Station P-04), but Field API ranked H-03 (East Dialysis & Maternity Wing) at #1 (expected appeared in Top-3).
- **Sindhi** (Phase 4 (CASCADE E2E)): Expected P-04 (Central Water Pumping Station P-04), but Field API ranked H-03 (East Dialysis & Maternity Wing) at #1 (expected appeared in Top-3).

### Incorrect Rank-1 Infrastructure Matches Recorded Separately

| Language | Concept | Expected | Predicted Top-1 | Expected Rank | Top-1 Score |
| --- | --- | --- | --- | ---: | ---: |
| Kashmiri | Water pumping station failure | P-04 (Central Water Pumping Station P-04) | H-03 (East Dialysis & Maternity Wing) | 2 | 0.6710 |
| Kashmiri | Hospital power disruption | H-01 (Navapur Civil General Hospital) | H-02 (Trauma & Emergency Medical Center) | 3 | 0.6511 |
| Manipuri | Hospital power disruption | H-01 (Navapur Civil General Hospital) | H-02 (Trauma & Emergency Medical Center) | 8 | 0.5072 |
| Manipuri | Backup generator activation | E-05 (Municipal Diesel Backup Plant) | H-03 (East Dialysis & Maternity Wing) | 2 | 0.4962 |
| Sanskrit | Telecom network outage | C-01 (Core Fiber & Telecom Exchange) | C-02 (Central Telecom Relay Tower) | 2 | 0.6662 |
| Sanskrit | Emergency response vehicle access | T-04 (East Freight & Ambulance Overpass) | T-02 (Central Ring Road Corridor) | 3 | 0.6637 |
| Sindhi | Water pumping station failure | P-04 (Central Water Pumping Station P-04) | H-03 (East Dialysis & Maternity Wing) | 2 | 0.6476 |
| Sindhi | Hospital power disruption | H-01 (Navapur Civil General Hospital) | H-03 (East Dialysis & Maternity Wing) | 3 | 0.6154 |

### Languages Requiring Further Evaluation
- **Bodo:** Low-resource language (Bodo); native-speaker infrastructure terminology review recommended.
- **Dogri:** Low-resource language (Dogri); native-speaker infrastructure terminology review recommended.
- **Kashmiri:** Partial semantic/E2E alignment (5/7 R@1, 7/7 R@3) — Low-resource language (Kashmiri Perso-Arabic); native-speaker infrastructure terminology review recommended.
- **Konkani:** Low-resource language (Konkani Devanagari); native-speaker infrastructure terminology review recommended.
- **Maithili:** Low-resource language (Maithili); native-speaker infrastructure terminology review recommended.
- **Manipuri:** Low-resource script (Manipuri Meetei Mayek); native-speaker infrastructure terminology review recommended.
- **Sanskrit:** Classical/formal register (Sanskrit); modern municipal utility vocabulary review recommended.
- **Santali:** Low-resource script (Santali Ol Chiki); native-speaker infrastructure terminology review recommended.
- **Sindhi:** Partial semantic/E2E alignment (5/7 R@1, 7/7 R@3) — Low-resource language (Sindhi Perso-Arabic); native-speaker infrastructure terminology review recommended.
