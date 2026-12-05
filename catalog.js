// The items GrocerySmart compares. Prices are compared per unit and totals use
// the same amount ("std") of each item at every store, so bulk sizes count fairly.
// term = what the Kroger price feed searches for. Keep ids stable: prices are saved by id.
window.GS_CATALOG = [
  {id:'milk', name:'Whole milk', unit:'gal', std:1, amt:'1 gallon', term:'whole milk gallon', key:'milk'},
  {id:'milk2', name:'2% milk', unit:'gal', std:1, amt:'1 gallon', term:'2% reduced fat milk gallon', key:'milk'},
  {id:'eggs', name:'Large eggs', unit:'dozen', std:1, amt:'12 eggs', term:'large white eggs 12 ct', key:'egg'},
  {id:'bread', name:'Whole wheat bread', unit:'oz', std:20, amt:'20 oz loaf', term:'100% whole wheat bread', key:'bread'},
  {id:'butter', name:'Butter', unit:'lb', std:1, amt:'1 lb', term:'salted butter 4 sticks', key:'butter'},
  {id:'cheese', name:'Shredded cheddar', unit:'oz', std:8, amt:'8 oz bag', term:'shredded mild cheddar cheese', key:'cheddar'},
  {id:'yogurt', name:'Plain yogurt', unit:'oz', std:32, amt:'32 oz tub', term:'plain yogurt 32 oz', key:'yogurt'},
  {id:'bananas', name:'Bananas', unit:'lb', std:2, amt:'2 lb', term:'bananas', key:'banana'},
  {id:'apples', name:'Gala apples', unit:'lb', std:3, amt:'3 lb', term:'gala apples', key:'apple'},
  {id:'potatoes', name:'Russet potatoes', unit:'lb', std:5, amt:'5 lb bag', term:'russet potatoes 5 lb', key:'potato'},
  {id:'onions', name:'Yellow onions', unit:'lb', std:3, amt:'3 lb bag', term:'yellow onions 3 lb', key:'onion'},
  {id:'chicken', name:'Chicken breast', unit:'lb', std:2, amt:'2 lb', term:'boneless skinless chicken breast', key:'chicken'},
  {id:'beef', name:'Ground beef 80/20', unit:'lb', std:1, amt:'1 lb', term:'ground beef 80% lean', key:'beef'},
  {id:'rice', name:'Long grain rice', unit:'lb', std:5, amt:'5 lb bag', term:'long grain white rice', key:'rice'},
  {id:'pasta', name:'Spaghetti', unit:'lb', std:1, amt:'1 lb box', term:'spaghetti pasta 16 oz', key:'spaghetti'},
  {id:'cereal', name:'Cheerios', unit:'oz', std:18, amt:'18 oz box', term:'cheerios', key:'cheerios'},
  {id:'oats', name:'Old fashioned oats', unit:'oz', std:42, amt:'42 oz canister', term:'old fashioned oats', key:'oat'},
  {id:'pb', name:'Peanut butter', unit:'oz', std:40, amt:'40 oz jar', term:'creamy peanut butter', key:'peanut'},
  {id:'coffee', name:'Ground coffee', unit:'oz', std:30, amt:'30 oz', term:'ground coffee medium roast', key:'coffee'},
  {id:'oj', name:'Orange juice', unit:'gal', std:0.40625, amt:'52 fl oz', term:'orange juice 52 oz', key:'orange'},
  {id:'beans', name:'Black beans, canned', unit:'oz', std:15, amt:'15 oz can', term:'black beans 15 oz can', key:'black bean'},
  {id:'tp', name:'Toilet paper', unit:'roll', std:12, amt:'12 rolls', term:'toilet paper 12 rolls', key:'toilet'}
];
