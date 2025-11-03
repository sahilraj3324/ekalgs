// Convert a single-digit month to two digits
let singleDigitMonth = '19';
let twoDigitMonth = singleDigitMonth.toString().padStart(6, '0');

console.log(twoDigitMonth); // Output: "08"
