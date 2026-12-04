---
client:
  premium: true
  region: EU
amount: 1500
quantity: 20
is_student: false
is_senior: true
---

[Premium support is included.]{client.premium}

[EU terms apply.]{client.region == "EU"}

[US terms apply.]{client.region == "US"}

[Volume discount applies.]{amount >= 1000}

[Bulk shipping applies.]{quantity >= 100}

[Special terms apply.]{client.premium && client.region == "EU"}

[A concession applies.]{is_student || is_senior}

[{{is_senior}}Senior rate applies.]

[{{is_student}}Student rate applies.]
