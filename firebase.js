const { initializeApp, cert } = require('firebase-admin/app')
const { getFirestore } = require('firebase-admin/firestore')
const admin = require('firebase-admin');

const serviceAccount = require('./creds.json')

initializeApp({
    credential: cert(serviceAccount),
    storageBucket: 'gs://ekalgs-donate.appspot.com'
})

const db = getFirestore()

const bucket = admin.storage().bucket();

// module.exports = bucket;

module.exports = { db ,bucket }