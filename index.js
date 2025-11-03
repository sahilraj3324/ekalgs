const express = require('express');
const cors = require('cors');
const Razorpay = require('razorpay');
const dotenv = require('dotenv');
const crypto = require('crypto');
// const serverless = require('serverless-http');
// const Transactions = require("./firebase");
const { db,bucket } = require('./firebase.js')
const app = express();
const bodyParser = require('body-parser');
const admin = require('firebase-admin');
// const bucket = require('./firebaseAdmin');
const { v4: uuidv4 } = require('uuid');



dotenv.config();

// app.use(
//     cors({
//       origin: ["https://donations.ekalgs.org","https://admin.ekalgs.org"],
//       credentials: true,
//     })
//   );

app.use(cors());

app.use(express.json());

// app.use(express.static('public'));
app.use('/images', express.static('images'));

app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());

const receipt_img_address = process.env.RECEIPT_IMG_ADDR;

const cron = require('node-cron');
const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const client = require('twilio')(accountSid, authToken);



// Admin login route
app.post('/admin/login', (req, res) => {
  const { email, password } = req.body;

  admin.auth().getUserByEmail(email)
    .then((userRecord) => {
      // User exists, attempt login
      return admin.auth().signInWithEmailAndPassword(email, password);
      
    })
    .then((userCredential) => {
      // Login successful
      res.status(200).json({ message: 'Login successful' });
    })
    .catch((error) => {
      // Error handling
      res.status(401).json({ message: 'Authentication failed', error: error.message });
    });
});




const puppeteer = require('puppeteer');

var fs = require('fs');
const { QuerySnapshot } = require('firebase-admin/firestore');

async function generate_jpg_receipt( name , contribution_type , amount , pay_id , date , receipt_no){
  const browser = await puppeteer.launch({
    executablePath: '/usr/bin/chromium-browser',
    headless: true, args: ["--no-sandbox", "--disable-setuid-sandbox"]
  });
  const page = await browser.newPage();


  // Set the viewport size and navigate to a blank HTML page
  await page.setViewport({ width: 3509, height: 2481 });

  await page.setContent(`<!DOCTYPE html>
  <html lang="en">
  <head>
  
      <meta charset="UTF-8">
      <meta name="viewport" content="width=device-width, initial-scale=1.0">
  

      <style>

      @import url('https://fonts.googleapis.com/css2?family=Mukta:wght@500&display=swap');

          *{
            font-family: 'Mukta', sans-serif;
          } 
          .receipt_image{
              height: 100vh;
              width: 100vw;
              /* position: absolute; */
          }
          .outer_div{
              margin: 0;
              padding: 0;
              /* height: 100vh;
              width: 100vw; */
          }
          .donor_name{
              position: absolute;
              top:78.4rem;
              left: 35.8rem;
              font-size:4.4rem;
          }
          .contri_type{
              position: absolute;
              top:88.5rem;
              left: 37.8rem;
              font-size:4.4rem;
          }
          .donation_amount{
              position: absolute;
              top:88.5rem;
              left: 140rem;
              font-size:4.4rem;
          }
          .bank_ref_no{
              position: absolute;
              top:65rem;
              left: 155.2rem;
              font-size:4rem;
          }
          .date{
              position: absolute;
              top:65.2rem;
              left: 105.4rem;
              font-size:4rem;
          }
          .receipt_no{
            position: absolute;
              top:65.2rem;
              left: 24.9rem;
              font-size:4rem;
          }
      </style>
      <title>Donation INVOICE</title>
  </head>
  <body>
      <div class="donor_name">${name}</div>
      <div class="contri_type">${contribution_type}</div>
      <div class="donation_amount">₹ ${amount}</div>
  
      <div class="bank_ref_no">${pay_id}</div>
      <div class="date">${date}</div>
      <div class="receipt_no">${receipt_no}</div>
      <div class="outer_div">
          <img class="receipt_image" src="${receipt_img_address}"></img>
      </div>
  </body>
  </html>`);

  // Capture a screenshot in JPG format
  const screenshotOptions = {
    type: 'jpeg',
    quality: 100, // JPEG quality (0-100)
  };

  const screenshotBuffer = await page.screenshot(screenshotOptions);
  // Convert the screenshotBuffer to Base64
  const base64Image = screenshotBuffer.toString('base64');

  // Log the Base64 representation
//   console.log(base64Image);

  
    // fs.writeFileSync('output.jpg', screenshotBuffer);
  
  await browser.close();
  return base64Image;
}




// generate_jpg_receipt("Nittin Y" , "sahjbjkfc" , "220000" , "pay_MAlwjbyysjkb53" , "20/03/2003" , "EKALGS/20/24/0001");






app.post("/api/razorpay/order", async (req,res) => {


    let instance = new Razorpay({ key_id: process.env.RAZORPAY_KEY, key_secret:  process.env.RAZORPAY_SECRET})

    var options = {
        amount: req.body.amount * 100,
        currency: "INR",
        receipt: "receipt#1"
        }

    instance.orders.create(options , function (err,order){
        if(err){
          console.log(err);
            return res.status(500).json({ message:"Server Error!"});
        }
        return res.status(200).json({ data: order , success: true, message: "Order created" });
    })
    

});

app.post("/api/razorpay/verify", async (req,res) => {

    // console.log(req);

    let body = req.body.response.razorpay_order_id + "|" + req.body.response.razorpay_payment_id;
    var expectedSignature = crypto.createHmac('sha256' , process.env.RAZORPAY_SECRET)
            .update(body.toString())
            .digest('hex');

    if(expectedSignature === req.body.response.razorpay_signature){
        let payment_id = req.body.response.razorpay_payment_id;
        let order_id = req.body.response.razorpay_order_id;
        let peopleRef = db.collection('Transactions').doc(payment_id).set({
            
            razorpay_payment_id: payment_id,
            razorpay_order_id: order_id,
            payment_status: "paid",
            ...req.body.data
        }, { merge: true })

        let receipt_no_ref = db.collection('Receipt_no').doc('receipt_number');

        // receipt_no_ref.get().then((querySnapshot)=>{
        //     console.log(querySnapshot);
        //     // querySnapshot.forEach(document => {
        //     //     console.log(document.data());
        //     // })
        // })

        let receipt_number = "------";

        await receipt_no_ref.get().then(function(doc) {
            if (doc.exists) {
              // Document data is in doc.data()
            //   let data = doc.data();
            receipt_number = doc.data()['number'];
            receipt_number = parseInt(receipt_number , 10);
            receipt_number = receipt_number+1;

            //   console.log("Document data:", data);
            } else {
              // Document doesn't exist
              console.log("Document does not exist!");
            }
          }).catch(function(error) {
            console.error("Error getting document:", error);
          });



        let date = new Date().toLocaleDateString("en-IN");
        let year = new Date().getFullYear();
        let month = new Date().getMonth();
        month = month+1;
        month = month.toString().padStart(2, '0');
        year = year.toString().substring(2);

        if(receipt_number != "------"){
            receipt_number = receipt_number.toString().padStart(6, '0');
        }

        let receipt_no = "EKALGS"+"/"+year.toString()+"/"+month.toString()+"/"+receipt_number;

        if(receipt_number != "------"){

            let peopleReff = db.collection('Transactions').doc(payment_id).set({
                
                receipt_no: receipt_no
            }, { merge: true });
            let receiptRef = db.collection('Receipt_no').doc('receipt_number').set({
                
                number: receipt_no.substring(receipt_no.length-1)
            }, { merge: true });
        }


        let b64_jpg = await generate_jpg_receipt(req.body.data.donor_name , req.body.data.introducer_contribution_type , req.body.data.amount ,payment_id , date.toString() , receipt_no);
        // console.log(b64_jpg);
        b64_jpg = (await b64_jpg).toString();


        const buffer = Buffer.from(b64_jpg, 'base64');
    const filename = `receipts/receipt-${uuidv4()}.jpg`;  // Or any suitable file name
    const file = bucket.file(filename);

    await file.save(buffer, {
      metadata: { contentType: 'image/jpeg' },
      public: true, // Make the file publicly accessible
    });

    const publicUrl = `https://storage.googleapis.com/${bucket.name}/${filename}`;
    console.log(publicUrl);




        // let peopleReff = db.collection('Transactions').doc(payment_id).set({

        //     base64_receipt_jpg: b64_jpg
            
        //     // razorpay_payment_id: payment_id,
        //     // razorpay_order_id: order_id,
        //     // payment_status: "paid",
        //     // ...req.body.data
        // }, { merge: true })

        // console.log(b64_jpg);


        // SEND Transaction successful whatsapp message

        client.messages
      .create({
         from: 'whatsapp:+919691067016',
        //  Hi Vikram G!\n\nCongratualations on your successful donation of ₹500 to Ekal Gram Sangathan.\nClick to download your donation receipt: https://storage.googleapis.com/ekalgs-donate.appspot.com/receipts/receipt-eb0d7c13-3746-4c14-8c4f-a8f3a1303133.jpg
        // आदरणीय Nittin Yadav जी,\n\nआपके द्वारा दिए गए रुपए  200 बैंक अंतरण के माध्यम से सधन्यवाद प्राप्त हुआ ।\nएकल अभियान आपका आभारी है ।\n\nअपनी रसीद डाउनलोड करने हेतु क्लिक करे : https://storage.googleapis.com/ekalgs-donate.appspot.com/receipts/receipt-eb0d7c13-3746-4c14-8c4f-a8f3a1303133.jpg
         body: 'आदरणीय '+req.body.data.donor_name+' जी,\n\nआपके द्वारा दिए गए रुपए  '+req.body.data.amount+' बैंक अंतरण के माध्यम से सधन्यवाद प्राप्त हुआ ।\nएकल अभियान आपका आभारी है ।\n\nअपनी रसीद डाउनलोड करने हेतु क्लिक करे : '+publicUrl,
         to: 'whatsapp:+91'+req.body.data.donor_phone
       })
      .then(message => console.log(message.sid));

      store_DOB_data(req.body.data.donor_dob.toString().slice(5) , req.body.data.donor_name+req.body.data.donor_phone+req.body.data.donor_dob, req.body.data)
      store_ANNI_data(req.body.data.donor_anniversary.toString().slice(5) , req.body.data.donor_name+req.body.data.donor_phone+req.body.data.donor_dob, req.body.data)

        res.status(200).json({message: "Success. Donation payment was Successful ! Thanks for your donation." , base64_jpg: b64_jpg});
    }
    else{
        res.status(500).json({message: "Payment Signature was Invalid. Please Retry."});
    }
    
});


app.get('/transactions', async (req, res) => {
  try {
    const transactionsRef = await db.collection('Transactions').get();
    const transactions = [];
    transactionsRef.forEach(doc => {
      transactions.push({ id: doc.id, ...doc.data() });
    });
    res.json(transactions);
  } catch (error) {
    console.error('Error fetching transactions: ', error);
    res.status(500).json({ error: 'Error fetching transactions' });
  }
});


app.post("/api/startTransaction", async (req,res) => {
    

    console.log(req.body);
    res.status(200).json({ success: true, message: "User Added" });
});


async function store_DOB_data(dateOfBirth, name, userData) {
  const dateOfBirthRef = db.collection('DOBs_AND_ANNIs').doc(dateOfBirth);
  const userRef = dateOfBirthRef.collection('DOB').doc(name);

  try {
    // Set user data
    await dateOfBirthRef.set({dummy:"dummy"});
    await userRef.set(userData);
    console.log('User\'s DOB data stored successfully.');
  } catch (error) {
    console.error('Error storing user\'s DOB data:', error);
  }
}

async function store_ANNI_data(anni_date, name, userData) {
  const anniRef = db.collection('DOBs_AND_ANNIs').doc(anni_date);
  const userRef = anniRef.collection('ANNI').doc(name);

  try {
    // Set user data
    await anniRef.set({dummy:"dummy"});
    await userRef.set(userData);
    console.log('User\'s ANNI data stored successfully.');
  } catch (error) {
    console.error('Error storing user\'s ANNI data:', error);
  }
}

// Function to fetch all documents inside the "DOB" collection
async function getAllUserData_And_send_wishes(todays_date) {
  const dobRef = db.collection('DOBs_AND_ANNIs').doc(todays_date).collection('DOB');

  try {
    const querySnapshot = await dobRef.get();
    // const userDataArray = [];
    querySnapshot.forEach(doc => {
      // userDataArray.push(doc.data());

      client.messages
      .create({
         from: 'whatsapp:+919691067016',
        //  आदरणीय  Nittin Yadav  जी, \nआपके जन्मदिन पर आपको ढेरों शुभकामनाएं |\nएकल परिवार आपके कुशल मंगल एवं उज्जवल भविष्य की कामना करता है |
         body: 'आदरणीय  '+ doc.data().donor_name+'  जी, \nआपके जन्मदिन पर आपको ढेरों शुभकामनाएं |\nएकल परिवार आपके कुशल मंगल एवं उज्जवल भविष्य की कामना करता है |',
         to: 'whatsapp:+91'+doc.data().donor_phone
       })
      .then(message => console.log(message.sid));

    });
    // console.log('User data:', userDataArray);
  } catch (error) {
    console.error('Error sending birthday wishes: ', error);
  }

  const anniRef = db.collection('DOBs_AND_ANNIs').doc(todays_date).collection('ANNI');
  try {
    const querySnapshot = await anniRef.get();
    // const userDataArray = [];
    querySnapshot.forEach(doc => {
      // userDataArray.push(doc.data());

      client.messages
      .create({
         from: 'whatsapp:+919691067016',
        //  आदरणीय  {{1}}  जी, \nआपकी सालगिरह पर आपको ढेरों शुभकामनाएं|\nएकल परिवार आपके कुशल मंगल एवं उज्जवल भविष्य की कामना करता है |
         body: 'आदरणीय  '+doc.data().donor_name+'  जी, \nआपकी सालगिरह पर आपको ढेरों शुभकामनाएं|\nएकल परिवार आपके कुशल मंगल एवं उज्जवल भविष्य की कामना करता है |',
         to: 'whatsapp:+91'+doc.data().donor_phone
       })
      .then(message => console.log(message.sid));

    });
    // console.log('User data:', userDataArray);
  } catch (error) {
    console.error('Error sending anniversary wishes: ', error);
  }
}


// Define your function
function myFunction() {
  console.log('Function execution started');
  const date = new Date();
  const only_curr_date_and_month = ((date.getMonth() + 1).toString().padStart(2, '0'))+'-'+(date.toLocaleDateString("en-IN", { day: "2-digit" }));

  console.log(getAllUserData_And_send_wishes(only_curr_date_and_month))
  console.log('Function execution completed for: ', only_curr_date_and_month);

  // client.messages
  // .create({
  //    from: 'whatsapp:+14155238886',
  //    body: 'Hi '+req.body.data.donor_name+'! Congratualations on your successful donation of ₹'+req.body.data.amount,
  //    to: 'whatsapp:+917428486861'
  //  })
  // .then(message => console.log(message.sid));
  
}

// Schedule the function to run at 12:03 AM every day
// cron.schedule('17 14 * * *', myFunction);


// async function myAsyncFunction() {
//   console.log('This asynchronous function runs every day at 12:01 AM');

//   const date = new Date();
//   const only_curr_date_and_month = ((date.getMonth() + 1).toString().padStart(2, '0'))+'-'+(date.toLocaleDateString("en-IN", { day: "2-digit" }));

//   console.log(getAllUserData_And_send_wishes(only_curr_date_and_month))
//   console.log('Function execution completed for: ', only_curr_date_and_month);

// }

// // Schedule the function to run every day at 10:26 PM
// const runAtSpecificTime = () => {
//   const now = new Date();
//   let millisTill1026 = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 13, 50, 0, 0) - now;
//   if (millisTill1026 < 0) {
//     millisTill1026 += 86400000; // it's after 10:26 PM, try 10:26 PM tomorrow.
//   }
//   setTimeout(async function(){
//     await myAsyncFunction();
//     setInterval(async () => {
//       await myAsyncFunction();
//     }, 24 * 60 * 60 * 1000); // Repeat every day
//   }, millisTill1026);
// }

// Call the function to start the scheduling process
// runAtSpecificTime();



// 1 0 * * *

const schedule = require('node-schedule');

const job = schedule.scheduleJob('1 0 * * *', myFunction);


app.get("/hello", async (req,res) => {
    

    res.send("hello");
});

app.get("/ab", async (req,res) => {
    

  res.send("Home of server.ekalgs.org");
});

const server = app.listen(3000, () => {


    console.log('Port binded to 3000');
});

process.on('SIGINT', () => {
  server.close(() => {
    console.log('Server closed');
    job.cancel();
    process.exit(0);
  });
});

// module.exports.handler = serverless(app);