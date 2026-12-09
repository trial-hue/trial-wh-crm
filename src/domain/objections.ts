export interface ObjectionAnswer {
  id: string
  objection: string
  answer: string
  proof: string
}

export const OBJECTION_ANSWERS: ObjectionAnswer[] = [
  {
    id: 'range',
    objection: 'Gardners stocks 300k titles, you only have 60k',
    answer: 'Our 60k covers the books that make up most of an indie\'s sales. Anything we don\'t hold, we can get any title in print in 2 to 4 days, on the same invoice.',
    proof: 'Ask what they ordered last week that sold. Almost all of it will be in our range.',
  },
  {
    id: 'delivery',
    objection: 'I\'m not sure you\'ll deliver reliably',
    answer: 'We deliver next day, and we publish our delivery scorecard every week so you can check us, not take our word for it.',
    proof: 'Hand over this week\'s scorecard printout.',
  },
  {
    id: 'happy',
    objection: 'I\'m happy with Gardners',
    answer: 'Keep Gardners. Try us for one category alongside them, say children\'s or your bestsellers, and compare the margin on a real month.',
    proof: 'At 50% off RRP vs 35 to 45%, a £2,000 month is worth £100 to £300 more to them.',
  },
  {
    id: 'margin',
    objection: 'Why switch at all?',
    answer: 'We give 50% off RRP. Gardners gives most independents 35 to 45%. That difference goes straight to their margin.',
    proof: 'Work it out on their own numbers: monthly spend x the discount gap.',
  },
]
