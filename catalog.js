// The items GrocerySmart compares. Prices are compared per unit and totals use
// the same amount ("std") of each item at every store, so bulk sizes count fairly.
// term = what the Kroger price feed searches for. Keep ids stable: prices are saved by id.
window.GS_CATALOG = [
  {id:'milk', name:'Whole milk', unit:'gal', std:1, amt:'1 gallon', term:'whole milk gallon'},
  {id:'milk2', name:'2% milk', unit:'gal', std:1, amt:'1 gallon', term:'2% reduced fat milk gallon'},
  {id:'eggs', name:'Large eggs', unit:'dozen', std:1, amt:'12 eggs', term:'large white eggs 12 ct'},
  {id:'bread', name:'Whole wheat bread', unit:'oz', std:20, amt:'20 oz loaf', term:'100% whole wheat bread'},
  {id:'butter', name:'Butter', unit:'lb', std:1, amt:'1 lb', term:'salted butter 4 sticks'},
  {id:'cheese', name:'Shredded cheddar', unit:'oz', std:8, amt:'8 oz bag', term:'shredded mild cheddar cheese'},
  {id:'yogurt', name:'Plain yogurt', unit:'oz', std:32, amt:'32 oz tub', term:'plain yogurt 32 oz'},
  {id:'bananas', name:'Bananas', unit:'lb', std:2, amt:'2 lb', term:'bananas'},
  {id:'apples', name:'Gala apples', unit:'lb', std:3, amt:'3 lb', term:'gala apples'},
  {id:'potatoes', name:'Russet potatoes', unit:'lb', std:5, amt:'5 lb bag', term:'russet potatoes 5 lb'},
  {id:'onions', name:'Yellow onions', unit:'lb', std:3, amt:'3 lb bag', term:'yellow onions 3 lb'},
  {id:'chicken', name:'Chicken breast', unit:'lb', std:2, amt:'2 lb', term:'boneless skinless chicken breast'},
  {id:'beef', name:'Ground beef 80/20', unit:'lb', std:1, amt:'1 lb', term:'ground beef 80% lean'},
  {id:'rice', name:'Long grain rice', unit:'lb', std:5, amt:'5 lb bag', term:'long grain white rice'},
  {id:'pasta', name:'Spaghetti', unit:'lb', std:1, amt:'1 lb box', term:'spaghetti pasta 16 oz'},
  {id:'cereal', name:'Cheerios', unit:'oz', std:18, amt:'18 oz box', term:'cheerios'},
  {id:'oats', name:'Old fashioned oats', unit:'oz', std:42, amt:'42 oz canister', term:'old fashioned oats'},
  {id:'pb', name:'Peanut butter', unit:'oz', std:40, amt:'40 oz jar', term:'creamy peanut butter'},
  {id:'coffee', name:'Ground coffee', unit:'oz', std:30, amt:'30 oz', term:'ground coffee medium roast'},
  {id:'oj', name:'Orange juice', unit:'gal', std:0.40625, amt:'52 fl oz', term:'orange juice 52 oz'},
  {id:'beans', name:'Black beans, canned', unit:'oz', std:15, amt:'15 oz can', term:'black beans 15 oz can'},
  {id:'tp', name:'Toilet paper', unit:'roll', std:12, amt:'12 rolls', term:'toilet paper 12 rolls'}
];
