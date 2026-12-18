//
// For guidance on how to create routes see:
// https://prototype-kit.service.gov.uk/docs/create-routes
//

const govukPrototypeKit = require('govuk-prototype-kit')
const router = govukPrototypeKit.requests.setupRouter()

// Add your routes here

const uploadedDocumentPreview = {
  fileName: 'document.jpg',
  fileSize: '2MB',
  imagePath: '/public/images/example-payslip.png'
}

function buildUploadedDocumentRows(uploadedDocuments) {
  return uploadedDocuments.map((document, index) => ([
    {
      text: `File ${index + 1}`
    },
    {
      html: `<a class="govuk-link" href="${document.imagePath}" target="_blank" rel="noreferrer noopener">${document.fileName}</a>, ${document.fileSize}`
    },
    {
      html: '<a class="govuk-link" href="#">Delete</a>'
    }
  ]))
}

function buildUploadedDocumentSummary(uploadedDocuments) {
  if (!uploadedDocuments || uploadedDocuments.length === 0) {
    return '<a class="govuk-link" href="/public/images/example-payslip.png" target="_blank" rel="noreferrer noopener">document.jpg</a>, 2MB'
  }

  return uploadedDocuments
    .map((document) => `<a class="govuk-link" href="${document.imagePath}" target="_blank" rel="noreferrer noopener">${document.fileName}</a>, ${document.fileSize}`)
    .join('<br>')
}

router.use(function (req, res, next) {
  if (req.method === 'GET' && !req.path.includes('.')) {
    if (req.query.returnUrl && req.query.returnUrl.startsWith('/')) {
      // Arrived from a Change link, so remember where to go back to
      req.session.returnUrl = req.query.returnUrl
    } else {
      // Any other page visit cancels it (e.g. they clicked Back instead)
      delete req.session.returnUrl
    }
    delete req.session.data.returnUrl   // keep it out of your form data
  }
  res.locals.returnUrl = req.session.returnUrl   // lets Back links return to the check page
  next()
})

// FE provider: remember which answers were submitted (confirmed) in this session
// Schools: Change link for 'Date your course started' on /schools/data_returned_qualifications.
// The change page returns to the qualifications page and shows a one-off success banner
// if the date changed.
function schoolsCourseStartDate (data) {
  const pad = v => String(v).trim().padStart(2, '0')
  const day = data['courseStartDate-day'] || '01'
  const month = data['courseStartDate-month'] || '09'
  const year = data['courseStartDate-year'] || '2018'
  return pad(day) + '/' + pad(month) + '/' + String(year).trim()
}

router.get('/schools/data_returned_qualifications_changed_start_date', function (req, res, next) {
  req.session.courseStartBefore = schoolsCourseStartDate(req.session.data)
  next()
})

// Runs before the returnUrl redirect so it works when coming from a Change link
router.post('/schools/data_returned_qualifications_changed_start_date', function (req, res, next) {
  if (schoolsCourseStartDate(req.session.data) !== req.session.courseStartBefore) {
    req.session.qualificationsUpdated = 'Date your course started has been updated'
  }
  delete req.session.courseStartBefore
  next()
})

router.get('/schools/data_returned_qualifications', function (req, res, next) {
  res.locals.courseStartDate = schoolsCourseStartDate(req.session.data)
  res.locals.qualificationsUpdated = req.session.qualificationsUpdated
  delete req.session.qualificationsUpdated   // show it once only
  next()
})

router.post('/fe/provider/*', function (req, res, next) {
  const confirmed = new Set(req.session.providerConfirmed || [])
  for (const [key, q] of Object.entries(providerQuestions)) {
    const form = req.body[PV + q.form]
    if (form && form[q.field] !== undefined) confirmed.add(key)
  }
  req.session.providerConfirmed = [...confirmed]
  next()
})

// Schools accept payment: 'no' cancels the claim. Registered before the
// returnUrl catch-all so a 'no' always reaches the cancelled page.
router.post('/schools/accept-payment', (req, res) => {
  if (req.session.data.acceptPayment === 'no') {
    delete req.session.returnUrl
    return res.redirect('/schools/payment-rejected')
  }
  const returnUrl = req.session.returnUrl
  if (returnUrl) {
    delete req.session.returnUrl
    return res.redirect(returnUrl)
  }
  res.redirect('/schools/how-we-will-use-your-information_nonotify')
})

// CONCEPT (FE provider): confirm the claimant's teaching hours with 'Is this correct?'
// Yes saves the claimant's answer as the provider's answer. No keeps the option they picked.
// Registered before the returnUrl catch-all so it can save the answer first.
router.post('/fe/provider/hours_confirm', (req, res) => {
  const data = req.session.data
  const formKey = 'further_education_payments_providers_claims_verification_teaching_hours_per_week_form'
  data[formKey] = data[formKey] || {}
  if (data.hoursCorrect === 'yes') {
    // Confirming keeps the claimant's own answer (example if this claimant has none)
    const claimantAnswer = (providerClaimantAnswers[data.claimant] || {}).hours || '12 or more hours per week, but fewer than 20'
    data[formKey].provider_verification_teaching_hours_per_week = claimantAnswer
    req.session.providerConfirmed = [...new Set([...(req.session.providerConfirmed || []), 'hours'])]
  }
  const returnUrl = req.session.returnUrl
  if (returnUrl) {
    delete req.session.returnUrl
    return res.redirect(returnUrl)
  }
  res.redirect('/fe/provider/age')
})

// FE start year: registered before the returnUrl catch-all so a Change from
// check answers still goes to the ineligible page for 'Before September 2022'.
router.post('/fe/start_year_responsibilities', (req, res, next) => {
  if (req.session.data.startyear === 'Before September 2022') {
    delete req.session.returnUrl
    req.session.data.academic = 'no'
    return res.redirect('/fe/ineligible_years')
  }
  req.session.data.academic = 'yes'
  next()
})

router.post('*', function (req, res, next) {
  const returnUrl = req.session.returnUrl
  if (returnUrl) {
    delete req.session.returnUrl
    return res.redirect(returnUrl)
  }
  next()
})

/* Parked (out of MVP scope): provider early stop, Year 3 proposed changes item 8
// FE PROVIDER: stop early (Year 3 proposed changes, item 8).
// Role page posts to /years; contract page posts to /performance.
const PV_ROLE = 'further_education_payments_providers_claims_verification_teaching_responsibilities_form'
const PV_CONTRACT = 'further_education_payments_providers_claims_verification_contract_type_form'

router.post('/fe/provider/years', (req, res, next) => {
  const role = (req.session.data[PV_ROLE] || {}).provider_verification_teaching_responsibilities
  if (role === 'No') return res.redirect('/fe/provider/check_ended')
  next()
})

router.post('/fe/provider/subject2', (req, res, next) => {
  const contract = (req.session.data[PV_CONTRACT] || {}).provider_verification_contract_type || ''
  if (contract.startsWith('Did not have a direct contract')) return res.redirect('/fe/provider/check_ended')
  next()
})

router.post('/fe/provider/performance', (req, res, next) => {
  const contract = (req.session.data[PV_CONTRACT] || {}).provider_verification_contract_type || ''
  if ((contract.startsWith('Does not currently have a direct contract') || contract.startsWith('Did not have a direct contract'))) return res.redirect('/fe/provider/check_ended')
  next()
})
*/

///////
// FE PROVIDER: which claimant is being verified
// Entry and check pages set the claimant; the shared question pages show
// {{ claimantName }} so the name matches whichever claim was opened from /fe/provider/home.
///////

const providerClaimants = {
  '/role': 'John Doe',
  '/check': 'John Doe',
  '/check_skip': 'Lorena Wood',
  '/check2': 'Lorena Wood',
  '/check3': 'Joshua Deets',
  '/check4': 'Clara Allen'
}

// Provider questions: where each answer is saved. Answers are saved as the option text, e.g. 'Fixed term'.
const PV = 'further_education_payments_providers_claims_verification_'
const providerQuestions = {
  role: { form: 'teaching_responsibilities_form', field: 'provider_verification_teaching_responsibilities' },
  years: { form: 'in_first_five_years_form', field: 'provider_verification_teaching_start_year' },
  qualification: { form: 'teaching_qualification_form', field: 'provider_verification_teaching_qualification' },
  contract: { form: 'contract_type_form', field: 'provider_verification_contract_type' },
  performance: { form: 'performance_and_discipline_form', field: 'provider_verification_performance_measures' },
  hours: { form: 'teaching_hours_per_week_form', field: 'provider_verification_teaching_hours_per_week' },
  age: { form: 'half_teaching_hours_form', field: 'provider_verification_half_teaching_hours' },
  subjects: { form: 'subjects_taught_form', field: 'provider_verification_subjects_taught', multiple: true },
  subject: { form: 'half_timetabled_teaching_time_form', field: 'provider_verification_half_timetabled_teaching_time' },
  employment: { form: 'continued_employment_form', field: 'provider_verification_continued_employment' }
}

// The answers already on each claim, before the provider changes anything.
// Add a claimant here to pre-fill their pages and show changes on their check page.
const providerClaimantAnswers = {
  'Lorena Wood': {
    contract: 'Permanent',
    performance: 'Yes',
    hours: '20 hours or more per week',
    age: 'Yes',
    subjects: ['Building and construction', 'Physics'],
    subject: 'Yes',
    employment: 'Yes'
  },
  'Joshua Deets': {
    contract: 'Permanent',
    performance: 'Yes',
    hours: '20 hours or more per week',
    age: 'Yes',
    subjects: ['Building and construction', 'Physics'],
    subject: 'Yes',
    employment: 'Yes'
  },
  'Clara Allen': {
    contract: 'Permanent',
    performance: 'Yes',
    hours: '20 hours or more per week',
    age: 'Yes',
    subjects: ['Building and construction', 'Physics'],
    subject: 'Yes',
    employment: 'Yes'
  }
}

// The courses each claimant listed, by subject. The provider confirms these on subject_area.
// A subject with no list here shows every eligible course for that subject (from app/data/fe-subject-courses.js),
// like the staging service. Example matches staging: all building and construction courses, plus 2 physics courses.
const exampleClaimCourses = { Physics: ['A or AS level physics', 'GCSE physics'] }
const providerClaimCourses = {
  'John Doe': exampleClaimCourses,
  'Lorena Wood': exampleClaimCourses,
  'Joshua Deets': exampleClaimCourses,
  'Clara Allen': exampleClaimCourses
}

// Current saved answer for each provider question (lists for checkbox questions)
function providerCurrentAnswers (data) {
  const answers = {}
  for (const [key, q] of Object.entries(providerQuestions)) {
    const value = (data[PV + q.form] || {})[q.field]
    answers[key] = q.multiple && value !== undefined ? [].concat(value).filter(v => v !== '') : value
  }
  return answers
}

const providerSame = (a, b) => JSON.stringify(a) === JSON.stringify(b)

router.use('/fe/provider', function (req, res, next) {
  const data = req.session.data

  // Tidy answers saved as lists like ['', 'Yes'] (shown as ',Yes') into a single answer
  // (checkbox questions are meant to be lists, so they're left alone)
  const multipleFields = Object.values(providerQuestions).filter(q => q.multiple).map(q => q.field)
  for (const [key, form] of Object.entries(data)) {
    if (!key.startsWith(PV) || !form || typeof form !== 'object') continue
    for (const [field, value] of Object.entries(form)) {
      if (Array.isArray(value) && !multipleFields.includes(field)) form[field] = value.filter(v => v !== '' && v !== '0').pop() || ''
    }
  }

  // Opening a claim from home (links have ?newClaim=yes), or a check page for a different
  // claimant: start from that claimant's answers, with nothing marked as changed
  const claimant = req.method === 'GET' && providerClaimants[req.path]
  const newClaim = req.query.newClaim === 'yes'
  delete data.newClaim
  if (claimant && (newClaim || data.providerClaimLoaded !== claimant + '|v2')) {
    data.claimant = claimant
    data.providerClaimLoaded = claimant + '|v2'
    Object.values(providerQuestions).forEach(q => { delete data[PV + q.form] })
    const original = providerClaimantAnswers[claimant] || {}
    for (const [key, value] of Object.entries(original)) {
      const q = providerQuestions[key]
      data[PV + q.form] = Object.assign({}, data[PV + q.form], { [q.field]: value })
    }
    req.session.providerChanged = []
    req.session.providerConfirmed = []
    req.session.providerSnapshot = providerCurrentAnswers(data)
  }

  // Spot answers changed since the last page: they can only change by submitting a page
  if (req.method === 'GET') {
    const current = providerCurrentAnswers(data)
    const before = req.session.providerSnapshot || current
    const changed = new Set(req.session.providerChanged || [])
    for (const key of Object.keys(current)) {
      if (!providerSame(current[key], before[key])) changed.add(key)
    }
    req.session.providerChanged = [...changed]
    req.session.providerSnapshot = current
  }

  res.locals.claimantName = data.claimant || 'John Doe'
  // What the claimant originally answered, for pages that ask the provider to confirm it
  res.locals.claimantOriginalAnswers = providerClaimantAnswers[data.claimant] || {}

  // Answers for the check pages: providerAnswers.hours.text, .changed
  const original = providerClaimantAnswers[data.claimant] || {}
  const current = providerCurrentAnswers(data)
  const changedThisSession = req.session.providerChanged || []
  res.locals.providerAnswers = {}
  for (const key of Object.keys(providerQuestions)) {
    const value = current[key]
    res.locals.providerAnswers[key] = {
      value: Array.isArray(value) ? (value.length ? value : undefined) : value,
      text: Array.isArray(value) ? (value.length ? value.map(v => v === 'none' ? 'Does not teach any of these subjects' : v).join(', ') : 'Not answered') : (value || 'Not answered'),
      // Only tag answers changed in this session, and not if changed back to the original
      changed: changedThisSession.includes(key) && !providerSame(value, original[key]),
      // Submitted on a page in this session (whether or not it changed)
      confirmed: (req.session.providerConfirmed || []).includes(key)
    }
  }

  // Courses the claimant listed, for the subjects currently selected (subject_area and check pages)
  const claimCourses = providerClaimCourses[data.claimant] || exampleClaimCourses
  const subjects = (current.subjects && current.subjects.length) ? current.subjects : ['Building and construction', 'Physics']
  const allCourses = s => ((require('./data/fe-subject-courses')[s] || {}).courses || []).map(c => typeof c === 'string' ? c : c.html)
  res.locals.providerCourses = subjects.filter(s => s !== 'none').map(s => ({ subject: s, courses: claimCourses[s] || allCourses(s) }))
  res.locals.providerCoursesText = res.locals.providerCourses.flatMap(s => s.courses)

  next()
})

router.get('/check-nursery', (req, res) => {
  const { nursery } = req.query

  if (nursery === 'little-stars-nursery') {
    return res.redirect('/ineligible-nursery')
  }

  return res.redirect('/teaching-qualification-confirmation')
})

router.get('/check-teaching-qualification', (req, res) => {
  const { hasEligibleTeachingQualification } = req.query

  if (hasEligibleTeachingQualification === 'no') {
    return res.redirect('/ineligible-teaching-qualification-held')
  }

  return res.redirect('/eligible-teaching-qualification-held')
})

router.get('/check-one-login-journey', (req, res) => {
  const { oneLoginJourney } = req.query

  if (oneLoginJourney === 'signed-out') {
    return res.redirect('/one-login-sign-in-email')
  }

  if (oneLoginJourney === 'sign-up') {
    return res.redirect('/one-login-sign-up-start')
  }

  return res.redirect('/one-login-continue-to-service')
})

router.get('/check-teacher-reference-number', (req, res) => {
  const { hasTeacherReferenceNumber } = req.query

  if (hasTeacherReferenceNumber === 'no') {
    return res.redirect('/teacher-auth-no-teacher-reference-number.html')
  }

  return res.redirect('/teacher-auth-record-match')
})

router.get('/check-teacher-auth-record-match', (req, res) => {
  const { teacherAuthRecordMatch } = req.query

  if (teacherAuthRecordMatch === 'not-matched') {
    return res.redirect('/teacher-auth-record-not-matched')
  }

  if (teacherAuthRecordMatch === 'matched-qualification-ineligible') {
    return res.redirect('/ineligible-qualification-confirmed')
  }

  return res.redirect('/eligibile-qualification-confirmed')
})

router.post('/confirm-where-you-work-uploaded', (req, res) => {
  


  return res.redirect('/accept-payment')
})

router.get('/check-uploaded-file', (req, res) => {
  const { isFileCorrect } = req.query

  if (isFileCorrect === 'no') {
    req.session.data.pendingUploadedDocument = null
    return res.redirect('/confirm-where-you-work')
  }

  const uploadedDocuments = req.session.data.uploadedDocuments || []
  const pendingUploadedDocument = req.session.data.pendingUploadedDocument || uploadedDocumentPreview

  req.session.data.uploadedDocuments = [...uploadedDocuments, pendingUploadedDocument]
  req.session.data.pendingUploadedDocument = null

  return res.redirect('/confirm-where-you-work-uploaded-documents')
})

router.get('/confirm-where-you-work-uploaded-documents', (req, res) => {
  const uploadedDocuments = req.session.data.uploadedDocuments || [uploadedDocumentPreview]

  return res.render('confirm-where-you-work-uploaded-documents', {
    uploadedDocumentRows: buildUploadedDocumentRows(uploadedDocuments)
  })
})

router.get('/check-another-document', (req, res) => {
  const { uploadAnotherDocument } = req.query

  if (uploadAnotherDocument === 'yes') {
    return res.redirect('/confirm-where-you-work')
  }

  return res.redirect('/confirm-where-you-work-uploaded-documents-confirmation')
})

router.get('/check-answers', (req, res) => {
  const uploadedDocuments = req.session.data.uploadedDocuments || [uploadedDocumentPreview]

  return res.render('check-answers', {
    uploadedDocumentsSummary: buildUploadedDocumentSummary(uploadedDocuments)
  })
})

router.get('/check-payment-acceptance', (req, res) => {
  const { acceptPayment } = req.query

  if (acceptPayment === 'no') {
    return res.redirect('/payment-rejected')
  }

  return res.redirect('/how-we-will-use-your-information')
})

router.get('/start-new-claim', (req, res) => {
  req.session.data = {}

  return res.redirect('/')
})

router.post('/feedback', (req, res) => {

  req.session.data.success = 'Your feedback has been submitted'

  res.redirect('/feedback')
})


router.post('/teaching-qualification-confirmation', (req, res) => {

  var hasEligibleTeachingQualification = req.session.data.hasEligibleTeachingQualification

  if (hasEligibleTeachingQualification == 'yes') {
    res.redirect('/eligibility-criteria')
  }else{
    res.redirect('/ineligible-teaching-qualification-held')
  }

})


router.post('/eligibility-criteria', (req, res) => {

  var hasEligibleWorking = req.session.data.hasEligibleWorking

  if (hasEligibleWorking == 'yes') {
    res.redirect('/check-teaching-qualification')
  }else{
    res.redirect('/ineligible-teaching-qualification-held')
  }

})


router.post('/hmrc', (req, res) => {

  var hmrcJourney = req.session.data.hmrcJourney

  if (hmrcJourney == 'error') {
    return res.redirect('/hmrc_error')
  }

  else if (hmrcJourney == 'good') {
    return res.redirect('/accept-payment')
  }

  else{
    return res.redirect('/hmrc_bad')
  }


})

router.get('/confirm-where-you-work-no-success', (req, res) => {
  res.render('confirm-where-you-work-no-success');
}) 


///////
// nursery search
///////

router.post('/nursery-search', (req, res) => {

  const nurserySearch = req.session.data.nurserySearch;

  if (nurserySearch === 'true') {
    res.redirect('/teaching-qualification-confirmation');
  } else if (nurserySearch === 'false') {
    res.redirect('/ineligible-nursery');
  } else {
    res.redirect('/nursery-results');
  }

});


router.post('/one-login-continue-to-service', (req, res) => {

  const oneLoginJourney = req.session.data.oneLoginJourney;

  if (oneLoginJourney == 'yes, ok qualification') {
    res.redirect('/eligibile-qualification-confirmed');
  } else if (oneLoginJourney == 'yes, bad qualification') {
    res.redirect('/ineligible-qualification-confirmed');
  }else {
    res.redirect('/teacher-auth-find-your-teaching-record');
  }

});

router.post('/eligibile-qualification-confirmed', (req, res) => {

  const oneLoginJourney = req.session.data.oneLoginJourney;

  if (oneLoginJourney == 'yes') {
    res.redirect('/hmrc_ni_returned');
  } else {
    res.redirect('/hmrc_ni');
  }

});


///////
// ops
///////


router.post('/ops/claims/payroll', (req, res) => {

  req.session.data.success = 'HMRC bank validation has been retried'

  res.redirect('/ops/claims/payroll')
})

router.post('/ops/services_ey', (req, res) => {

  var autoApproval = req.session.data.automatic_approvals

  if (autoApproval == 'true') {
    req.session.data.success = 'on'
  }else{
    req.session.data.success = 'off'
  }

  res.redirect('/ops/services_ey')

})



router.post('/teacher-auth-national-insurance-number', (req, res) => {

  var national = req.session.data.hasNationalInsuranceNumber

  if (national == 'yes') {

    res.redirect('teacher-auth-record-match')

  }else{
    res.redirect('teacher-auth-teacher-reference-number')
  }
  
})



///////////////////

///// claimant model

///////////////////


router.post('/claimantmodel/start', (req, res) => {

  var type = req.session.data.logintype
  var claimNumber = req.session.data.claimNumber

  if (type == 'ref') {

    if (claimNumber == 'rejected') {
      res.redirect('claim-rejected')
    }
    else if (claimNumber == 'not found') {
      res.redirect('claim-not-found')
    }
    else{
      res.redirect('sent_you_an_email')
    }

  }else{
    res.redirect('one-login-start')
  }
  
})


router.post('/claimantmodel/bank-details', (req, res) => {

  req.session.data.success = 'Bank details have been updated'

  res.redirect('/claimantmodel/check_progress_result')
})

// Claim progress page: show the success banner once, then clear it
router.get('/claimantmodel/check_progress_result', (req, res) => {
  const successBanner = req.session.data.success
  req.session.data.success = ''
  res.render('claimantmodel/check_progress_result', { successBanner })
})






///////////////////

///// STRI SCHOOL PAYMENTS

///////////////////



router.get('/schools/start', function (req, res) {

  if (req.query.oneLoginReturnJourney) {
    req.session.oneLoginReturnJourney = req.query.oneLoginReturnJourney
  }

  if (req.query.dataType) {
    req.session.dataType = req.query.dataType
  }

  // /schools/start?claim=current skips the HMRC check and document upload for the rest of the journey.
  // Visiting /schools/start without it turns this off again.
  if (req.query.claim === 'current') {
    req.session.data.claim = 'current'
  } else {
    delete req.session.data.claim
  }

  res.render('schools/start')
})



///////
// school search
///////

router.post('/schools/school_search', (req, res) => {

  const schoolSearch = req.session.data.schoolSearch;

  if (schoolSearch == 'true') {
    res.redirect('school_search_result');
  } else if (schoolSearch == 'false') {
    res.redirect('school_ineligible');
  } 

});

router.post('/schools/one-login-continue-to-service', (req, res) => {

  const schoolSearch = req.session.data.oneLoginReturnJourney;

  if (schoolSearch == 'scenario_one') {
    // Has an NI number: after the qualification page, ask them to confirm it
    req.session.data.niQuestion = 'confirm'
    res.redirect('prototype_qualification');
  } else if (schoolSearch == 'scenario_two') {
    // No NI number held: after the qualification page, ask them to enter it
    req.session.data.niQuestion = 'enter'
    res.redirect('prototype_qualification');
  } else if (schoolSearch == 'no previous claims, teacher auth not attached') {
    res.redirect('teacher-auth-find-your-teaching-record');
  } else if (schoolSearch == 'not_within_five_years') {
    res.redirect('ineligible_years');
  } else if (schoolSearch == 'qts_after_sept_2026') {
    res.redirect('ineligible_qts');
  } else{
    res.redirect('previous_claims');
  }

});


router.post('/schools/teacher-auth-national-insurance-number', (req, res) => {

  var national = req.session.data.hasNationalInsuranceNumber

  if (national == 'yes') {

    res.redirect('/schools/teacher-auth-record-match')

  }else{
    res.redirect('/schools/teacher-auth-teacher-reference-number')
  }
  
})

router.post('/schools/teacher-auth-teacher-reference-number', (req, res) => {

  var national = req.session.data.hasTeacherReferenceNumber

  if (national == 'yes') {

    res.redirect('/schools/teacher-auth-record-match')

  }else{
    res.redirect('/schools/teacher-auth-no-teacher-reference-number')
  }
  
})


router.post('/schools/school_hours', (req, res) => {

  const theHours = req.session.data.hours;

  if (theHours == 'Yes') {
    // Supply teacher pages (supply_teacher, entire_term_contract, employed_directly)
    // are out of the flow for now: the performance page covers supply teachers instead
    res.redirect('performance');
  } else {
    res.redirect('school_ineligible_hours');
  } 

});

// Schools supply teacher question: supply teachers are asked about their contract
router.post('/schools/supply_teacher', (req, res) => {
  if (req.session.data.supplyTeacher === 'yes') {
    return res.redirect('/schools/entire_term_contract')
  }
  res.redirect('/schools/performance')
})

// Schools supply teacher contract question: no contract for a full term is not eligible
router.post('/schools/entire_term_contract', (req, res) => {
  if (req.session.data.entireTermContract === 'no') {
    return res.redirect('/schools/ineligible_supply')
  }
  res.redirect('/schools/employed_directly')
})

// Schools supply teacher: employed directly by the school, or through an agency
router.post('/schools/employed_directly', (req, res) => {
  if (req.session.data.employedDirectly === 'no') {
    return res.redirect('/schools/ineligible_supply')
  }
  res.redirect('/schools/performance')
})

// Schools performance and discipline question
router.post('/schools/performance', (req, res) => {
  if (req.session.data.schoolsPerformance === 'no') {
    return res.redirect('/schools/ineligible_performance')
  }
  res.redirect('/schools/one-login-start')
})

// Prototype-only qualification check: picks which qualification page to show
router.post('/schools/prototype_qualification', (req, res) => {
  if (req.session.data.qualificationScenario === 'no eligible qualification') {
    return res.redirect('/schools/data_returned_qualifications_no_match')
  }
  res.redirect('/schools/data_returned_qualifications_show')
})

// National Insurance number pages come after the qualification page
function schoolsNiNext (req, res) {
  res.redirect('/schools/hmrc')
}
router.post('/schools/hmrc_ni', schoolsNiNext)
router.post('/schools/hmrc_ni_returned', schoolsNiNext)

router.post('/schools/school_search_result', (req, res) => {

  const schoolValid = req.session.data.schoolValid;

  if (schoolValid == 'school valid') {
    res.redirect('/schools/school_hours');
  } else {
    res.redirect('/schools/school_ineligible');
  } 

});

router.post('/schools/teacher-auth-record-match', (req, res) => {
  
  const teacherAuthRecordMatch = req.session.data.teacherAuthRecordMatch;

  if (teacherAuthRecordMatch === 'matched') {
    // Record found: use the same qualification step as the One Login scenarios.
    // If they gave their NI number to find their record, ask them to confirm it later; otherwise ask them to enter it.
    req.session.data.niQuestion = req.session.data.hasNationalInsuranceNumber === 'yes' ? 'confirm' : 'enter'
    return res.redirect('prototype_qualification')
  }

  else if (teacherAuthRecordMatch === 'matched-qualification-ineligible') {
    return res.redirect('ineligible-qualification-confirmed')
  }

  else{
    return res.redirect('teacher-auth-record-not-matched')
  }

})

router.post('/schools/data_returned', (req, res) => {
  
  const isCorrect = req.session.data.correct;
  const dataType = req.session.data.dataType;

  if (dataType === 'Yes, details eligible') {

    return res.redirect('hmrc')

  } else if (dataType === 'Yes, but not eligible') {

    return res.redirect('data_returned_ineligible')

  }else{
    return res.redirect('data_returned_incorrect')
  }

})

// Current claim window (from /schools/start?claim=current): skip the HMRC page entirely
router.get('/schools/hmrc', (req, res, next) => {
  if (req.session.data.claim === 'current') {
    req.session.data.hmrcJourney = 'current'
    req.session.data.success = ''
    req.session.data.successText = ''
    return res.redirect('/schools/accept-payment')
  }
  next()
})

router.post('/schools/hmrc', (req, res) => {

  var hmrcJourney = req.session.data.hmrcJourney

  if (hmrcJourney == 'current') {
    // Current claim window: no HMRC check or document upload
    req.session.data.success = ''
    req.session.data.successText = ''
    return res.redirect('accept-payment')
  }

  if (hmrcJourney == 'error') {
    return res.redirect('hmrc_error')
  }

  else if (hmrcJourney == 'good') {
    req.session.data.success = ""
    req.session.data.successText = ''
    return res.redirect('accept-payment')
  }

  else{
    return res.redirect('hmrc_bad')
  }


})


// Course start date change page: if there's no returnUrl, go back to the qualifications page
router.post('/schools/data_returned_qualifications_changed_start_date', (req, res) => {
  res.redirect('/schools/data_returned_qualifications')
})

router.post('/schools/data_returned_teacher', (req, res) => {

  var contact = req.session.data.contact

  if (contact == 'yes') {
    req.session.data.success = ""
    req.session.data.successText = ''
  }else{
    req.session.data.success = "We've received the details you provided."
    req.session.data.successText = "We'll review them and contact you if we need more information."
  }
 
  return res.redirect('data_returned_qualifications')
  
})

///////
// SCHOOLS: add a qualification on /schools/data_returned_qualifications
// Only chemistry, computing, maths or physics qualifications can be added.
///////

const schoolsAddableSubjects = ['Chemistry', 'Computing', 'Maths', 'Physics']

router.get('/schools/data_returned_qualifications_add', (req, res) => {
  res.locals.errors = req.session.addQualificationErrors || []
  // Look up an error by field, e.g. errorMap['#new-qualification-type']
  res.locals.errorMap = Object.fromEntries(res.locals.errors.map(e => [e.href, e.text]))
  delete req.session.addQualificationErrors
  res.render('schools/data_returned_qualifications_add', { subjects: schoolsAddableSubjects })
})

// Shared by both add pages. options.page: the add page to return to with errors.
// options.allowedSubjects: if set, the subject must be one of these.
function schoolsAddQualification (req, res, options) {
  const data = req.session.data
  const type = data.newQualificationType
  // On the eligible page each type has its own subject field and list
  const byType = options.subjectsByType && options.subjectsByType[type]
  const subject = ((byType ? data[byType.field] : data.newQualificationSubject) || '').trim()
  const subjectHref = byType ? '#new-qualification-subject-' + byType.slug : '#new-qualification-subject'
  const errors = []

  if (!type) errors.push({ text: 'Select the type of qualification', href: '#new-qualification-type' })
  const allowed = byType ? byType.subjects : options.allowedSubjects
  if (options.subjectsByType && !byType) {
    // no type chosen yet, so there's no subject list to check
  } else if (!subject) {
    errors.push({ text: allowed ? 'Select the subject of the qualification' : 'Enter the subject of the qualification', href: subjectHref })
  } else if (allowed && !allowed.includes(subject)) {
    errors.push({ text: 'Select a chemistry, computing, maths or physics subject from the list', href: subjectHref })
  }

  // Prototype only: the form sends the file name, not the file itself
  const certificate = data.newQualificationCertificate
  if (!certificate) errors.push({ text: 'Upload your qualification certificate', href: '#new-qualification-certificate' })
  else if (!/\.(pdf|jpe?g|png)$/i.test(certificate)) errors.push({ text: 'The selected file must be a PDF, JPG or PNG', href: '#new-qualification-certificate' })

  if (errors.length) {
    req.session.addQualificationErrors = errors
    return res.redirect(options.page)
  }

  const qualification = {
    type: type,
    subject: subject,
    certificate: certificate
  }
  if (options.corrected) {
    data.correctedQualification = qualification
  } else {
    data.addedQualifications = (data.addedQualifications || []).concat(qualification)
  }
  ;['newQualificationType', 'newQualificationSubject', 'newQualificationCertificate']
    .concat(Object.values(options.subjectsByType || {}).map(t => t.field))
    .forEach(key => { delete data[key] })

  if (options.corrected) {
    req.session.matchUpdated = true
    const returnTo = req.session.correctReturnTo || '/schools/data_returned_qualifications_match'
    delete req.session.correctReturnTo
    return res.redirect(returnTo)
  }
  req.session.addedUpdated = 'Qualification added'
  res.redirect('/schools/data_returned_qualifications_added')
}

// Add a qualification: free text subject
router.post('/schools/data_returned_qualifications_add', (req, res) => {
  schoolsAddQualification(req, res, { page: '/schools/data_returned_qualifications_add' })
})

// Add a qualification: subject picked from the eligible subjects list (autocomplete)
const schoolsEligibleSubjects = require('./data/schools-eligible-subjects')
// ITT and QTS must be confirmed by the provider, so only degrees can be added or corrected
const schoolsDegreeOnly = { 'Higher Education': schoolsEligibleSubjects['Higher Education'] }

router.get('/schools/data_returned_qualifications_add_eligible', (req, res) => {
  res.locals.errors = req.session.addQualificationErrors || []
  res.locals.errorMap = Object.fromEntries(res.locals.errors.map(e => [e.href, e.text]))
  delete req.session.addQualificationErrors
  res.render('schools/data_returned_qualifications_add_eligible', { qualificationTypes: schoolsDegreeOnly, degreeOnly: true })
})

router.post('/schools/data_returned_qualifications_add_eligible', (req, res) => {
  schoolsAddQualification(req, res, {
    page: '/schools/data_returned_qualifications_add_eligible',
    subjectsByType: schoolsDegreeOnly
  })
})

// Eligible match found: confirm the eligible qualification on their record
// The eligible qualification on record (example data)
const schoolsMatchedQualification = {
  type: 'Higher Education',
  subject: 'Applied computing'
}

function schoolsCompareCorrection (corrected) {
  const original = schoolsMatchedQualification
  return corrected ? {
    type: corrected.type !== original.type,
    subject: corrected.subject !== original.subject
  } : {}
}

// Concept: 'show, don't ask' - the eligible qualification is shown, with no question
router.get('/schools/data_returned_qualifications_show', (req, res) => {
  res.render('schools/data_returned_qualifications_show', { qualification: schoolsMatchedQualification })
})

// After the qualification step, go to the National Insurance question saved at One Login
function schoolsQualificationNext (req, res) {
  req.session.data.success = ''
  req.session.data.successText = ''
  if (req.session.data.niQuestion === 'confirm') {
    req.session.data.success = 'Your teaching details have been found'
    return res.redirect('/schools/hmrc_ni_returned')
  }
  res.redirect('/schools/hmrc_ni')
}

router.post('/schools/data_returned_qualifications_show', schoolsQualificationNext)

// International degree added with a certificate: the claim continues and DfE checks it
router.post('/schools/data_returned_qualifications_international', (req, res) => {
  // Single upload: certificate was uploaded on this page, so check it next
  if (req.session.data.uploadFlow !== 'multi') {
    return res.redirect('/schools/data_returned_qualifications_international_uploaded')
  }
  res.redirect('/schools/international_evidence')
})

// Prototype-only: choose the single or multiple upload flow for international degrees
router.post('/schools/prototype_upload_flow', (req, res) => {
  // Single upload asks for the degree subject first
  if (req.session.data.uploadFlow !== 'multi') {
    return res.redirect('/schools/international_degree_subject')
  }
  res.redirect('/schools/data_returned_qualifications_international')
})

// Single upload: international degree subject. Only chemistry, computing, maths and physics are eligible.
router.post('/schools/international_degree_subject', (req, res) => {
  const subject = req.session.data.intDegreeSubject
  if (!subject) {
    return res.redirect('/schools/international_degree_subject')
  }
  if (subject === 'Another subject') {
    return res.redirect('/schools/ineligible_international_subject')
  }
  // Pre-fill the Subject field on the 'Add an international degree' page
  req.session.data.intSubject = subject
  res.redirect('/schools/data_returned_qualifications_international')
})

///////
// SCHOOLS: evidence for an international degree
// Two documents, each uploaded one file at a time (MoJ 'upload files' pattern):
// upload -> check the file -> files added (upload another?) -> next document
///////
const internationalEvidenceDocs = {
  certificate: {
    key: 'certificate',
    caption: 'Evidence for your international degree',
    uploadTitle: 'Upload your degree certificate',
    intro: [
      'You can upload a scan or photo of your degree certificate.',
      'If your certificate is not in English, you’ll also need to upload a certified translation. You can add this as another file.'
    ],
    uploadHint: 'Your file must be a PDF, JPG or PNG and smaller than 10MB',
    uploadBack: '/schools/data_returned_qualifications_international',
    checkTitle: 'Check your degree certificate',
    checkQuestion: 'Does this file show your name, your degree and the date it was awarded?',
    filesTitle: 'Your degree certificate',
    anotherQuestion: 'Do you want to upload another file for your degree certificate?',
    anotherHint: 'For example, a certified translation or another page of your certificate',
    exampleName: 'degree-certificate.pdf',
    next: '/schools/international_evidence/enic/upload'
  },
  enic: {
    key: 'enic',
    caption: 'Evidence for your international degree',
    uploadTitle: 'Upload your UK ENIC Statement of Comparability',
    intro: [
      'A Statement of Comparability from UK ENIC shows how your degree compares to a UK degree. We need it to check your degree meets the criteria for this payment.'
    ],
    detailsTitle: 'If you do not have a Statement of Comparability',
    detailsHtml: '<p class="govuk-body">You can apply for one on the <a class="govuk-link" href="https://www.enic.org.uk" target="_blank" rel="noreferrer noopener">UK ENIC website (opens in new tab)</a>.</p><p class="govuk-body govuk-!-margin-bottom-0">Once you have it, you can come back and start your claim again.</p>',
    uploadHint: 'Your file must be a PDF, JPG or PNG and smaller than 10MB',
    uploadBack: '/schools/international_evidence/certificate/files',
    checkTitle: 'Check your Statement of Comparability',
    checkQuestion: 'Does this file show your name, your degree and how it compares to a UK degree?',
    filesTitle: 'Your UK ENIC Statement of Comparability',
    anotherQuestion: 'Do you want to upload another file for your Statement of Comparability?',
    anotherHint: 'For example, another page of your statement',
    exampleName: 'uk-enic-statement-of-comparability.pdf',
    next: 'continue'
  }
}

function intEvidence (req) {
  const data = req.session.data
  if (!data.intEvidence || typeof data.intEvidence !== 'object') data.intEvidence = {}
  if (!Array.isArray(data.intEvidence.certificate)) data.intEvidence.certificate = []
  if (!Array.isArray(data.intEvidence.enic)) data.intEvidence.enic = []
  return data.intEvidence
}

function takeDeletedBanner (req) {
  const name = req.session.intEvidenceDeleted
  delete req.session.intEvidenceDeleted
  return name
}

router.get('/schools/international_evidence/:doc/upload', (req, res, next) => {
  const doc = internationalEvidenceDocs[req.params.doc]
  if (!doc) return next()
  res.render('schools/international_evidence_upload', { doc, deletedFile: takeDeletedBanner(req) })
})

router.post('/schools/international_evidence/:doc/upload', (req, res, next) => {
  const doc = internationalEvidenceDocs[req.params.doc]
  if (!doc) return next()
  // The prototype only gets the file name. Use an example name if none was chosen.
  const chosen = (req.session.data.evidenceFile || '').toString().split(/[\\/]/).pop()
  req.session.intEvidencePending = { doc: doc.key, name: chosen || doc.exampleName, size: '2MB' }
  req.session.data.evidenceFile = ''
  res.redirect('/schools/international_evidence/' + doc.key + '/check')
})

router.get('/schools/international_evidence/:doc/check', (req, res, next) => {
  const doc = internationalEvidenceDocs[req.params.doc]
  if (!doc) return next()
  const pending = req.session.intEvidencePending
  if (!pending || pending.doc !== doc.key) return res.redirect('/schools/international_evidence/' + doc.key + '/upload')
  res.render('schools/international_evidence_check', { doc, pending })
})

router.post('/schools/international_evidence/:doc/check', (req, res, next) => {
  const doc = internationalEvidenceDocs[req.params.doc]
  if (!doc) return next()
  const answer = req.session.data.evidenceCorrect
  req.session.data.evidenceCorrect = ''
  if (answer !== 'yes') return res.redirect('/schools/international_evidence/' + doc.key + '/upload')
  const pending = req.session.intEvidencePending
  if (pending && pending.doc === doc.key) intEvidence(req)[doc.key].push({ name: pending.name, size: pending.size })
  delete req.session.intEvidencePending
  res.redirect('/schools/international_evidence/' + doc.key + '/files')
})

router.get('/schools/international_evidence/:doc/files', (req, res, next) => {
  const doc = internationalEvidenceDocs[req.params.doc]
  if (!doc) return next()
  const files = intEvidence(req)[doc.key]
  if (!files.length) return res.redirect('/schools/international_evidence/' + doc.key + '/upload')
  res.render('schools/international_evidence_files', { doc, files, deletedFile: takeDeletedBanner(req) })
})

router.post('/schools/international_evidence/:doc/files', (req, res, next) => {
  const doc = internationalEvidenceDocs[req.params.doc]
  if (!doc) return next()
  const another = req.session.data.evidenceAnother
  req.session.data.evidenceAnother = ''
  if (another === 'yes') return res.redirect('/schools/international_evidence/' + doc.key + '/upload')
  if (doc.next !== 'continue') return res.redirect(doc.next)
  // Both documents uploaded: carry on to the National Insurance question
  req.session.data.internationalQualificationAdded = 'yes'
  req.session.data.certificateUploadedBanner = 'yes'
  schoolsQualificationNext(req, res)
})

// IN THE JOURNEY: one upload page for all degree evidence, one file at a time,
// then an 'uploaded' page listing files with 'upload another?' (MoJ upload files pattern).
// The two-document step-by-step pages above are kept as a backup.
function degreeEvidence (req) {
  const evidence = intEvidence(req)
  if (!Array.isArray(evidence.degree)) evidence.degree = []
  return evidence.degree
}

function takeEvidenceBanner (req) {
  const banner = req.session.intEvidenceBanner
  delete req.session.intEvidenceBanner
  return banner
}

router.get('/schools/international_evidence', (req, res) => {
  res.render('schools/international_evidence', {
    banner: takeEvidenceBanner(req),
    hasFiles: degreeEvidence(req).length > 0
  })
})

router.post('/schools/international_evidence', (req, res) => {
  const data = req.session.data
  // The prototype only gets the file name. Use an example name if none was chosen.
  const files = degreeEvidence(req)
  const examples = ['degree-certificate.pdf', 'uk-enic-statement-of-comparability.pdf']
  const chosen = (data.evidenceFile || '').toString().split(/[\\/]/).pop()
  files.push({ name: chosen || examples[files.length] || 'evidence-' + (files.length + 1) + '.pdf', size: '2MB' })
  data.evidenceFile = ''
  res.redirect('/schools/international_evidence/uploaded')
})

router.get('/schools/international_evidence/uploaded', (req, res) => {
  const files = degreeEvidence(req)
  if (!files.length) return res.redirect('/schools/international_evidence')
  res.render('schools/international_evidence_uploaded', { files, banner: takeEvidenceBanner(req) })
})

router.post('/schools/international_evidence/uploaded', (req, res) => {
  const another = req.session.data.evidenceAnother
  req.session.data.evidenceAnother = ''
  if (another === 'yes') return res.redirect('/schools/international_evidence')
  req.session.data.internationalQualificationAdded = 'yes'
  req.session.data.certificateUploadedBanner = 'yes'
  schoolsQualificationNext(req, res)
})

// Delete: more files left, stay on the uploaded page. None left, back to the upload page.
router.get('/schools/international_evidence/delete/:index', (req, res) => {
  const files = degreeEvidence(req)
  const index = parseInt(req.params.index, 10)
  if (files[index]) {
    req.session.intEvidenceBanner = 'File named ' + files[index].name + ' has been deleted'
    files.splice(index, 1)
  }
  res.redirect(files.length ? '/schools/international_evidence/uploaded' : '/schools/international_evidence')
})

// Delete a file. More files left: stay on the list. None left: back to the upload page.
router.get('/schools/international_evidence/:doc/delete/:index', (req, res, next) => {
  const doc = internationalEvidenceDocs[req.params.doc]
  if (!doc) return next()
  const files = intEvidence(req)[doc.key]
  const index = parseInt(req.params.index, 10)
  if (files[index]) {
    req.session.intEvidenceDeleted = files[index].name
    files.splice(index, 1)
  }
  res.redirect('/schools/international_evidence/' + doc.key + (files.length ? '/files' : '/upload'))
})

// Check the uploaded certificate before carrying on with the claim
router.post('/schools/data_returned_qualifications_international_uploaded', (req, res) => {
  if (req.session.data.isCertificateCorrect === 'no') {
    return res.redirect('/schools/data_returned_qualifications_international')
  }
  req.session.data.internationalQualificationAdded = 'yes'
  req.session.data.certificateUploadedBanner = 'single'
  schoolsQualificationNext(req, res)
})

// NI pages: show the 'certificate uploaded' banner once, straight after the upload
function schoolsNiPage (view) {
  return (req, res) => {
    // 'single' = degree certificate only, 'yes' = multiple upload flow
    const certificateUploaded = req.session.data.certificateUploadedBanner || ''
    req.session.data.certificateUploadedBanner = ''
    res.render(view, { certificateUploaded })
  }
}
router.get('/schools/hmrc_ni', schoolsNiPage('schools/hmrc_ni'))
router.get('/schools/hmrc_ni_returned', schoolsNiPage('schools/hmrc_ni_returned'))

router.get('/schools/data_returned_qualifications_match', (req, res) => {
  res.locals.matchError = req.session.matchError
  delete req.session.matchError
  res.locals.matchUpdated = req.session.matchUpdated
  delete req.session.matchUpdated   // banner shows once only

  const corrected = req.session.data.correctedQualification
  const original = schoolsMatchedQualification
  res.render('schools/data_returned_qualifications_match', {
    corrected: corrected,
    changed: corrected ? {
      type: corrected.type !== original.type,
      subject: corrected.subject !== original.subject
    } : {}
  })
})

router.post('/schools/data_returned_qualifications_match', (req, res) => {
  const answer = req.session.data.qualificationMatchCorrect
  delete req.session.data.qualificationMatchCorrect   // ask again each time

  // After a correction there's no question, just Continue
  if (req.session.data.correctedQualification) {
    req.session.data.success = "We've received the details you provided."
    req.session.data.successText = "We'll review them and contact you if we need more information."
    return res.redirect('/schools/hmrc')
  }

  if (answer === 'yes') {
    req.session.data.success = ''
    req.session.data.successText = ''
    return res.redirect('/schools/hmrc')
  }
  // No: correct the qualification on record, starting from what we hold
  if (answer === 'no') {
    Object.assign(req.session.data, {
      newQualificationType: 'Higher Education',
      newQualificationSubjectHigherEducation: 'Applied computing'
    })
    return res.redirect('/schools/data_returned_qualifications_correct?from=match')
  }
  req.session.matchError = 'Select yes if this qualification is correct'
  res.redirect('/schools/data_returned_qualifications_match')
})

// No eligible match: shows what we hold and how to get it corrected. A dead end: nothing can be added or edited here
router.get('/schools/data_returned_qualifications_no_match', (req, res) => {
  res.render('schools/data_returned_qualifications_no_match')
})

// Correct the qualification on record (from 'No' on the eligible match page)
router.get('/schools/data_returned_qualifications_correct', (req, res) => {
  if (req.query.from === 'match') req.session.correctReturnTo = '/schools/data_returned_qualifications_match'
  res.locals.correctBack = req.session.correctReturnTo || '/schools/data_returned_qualifications_match'
  const corrected = req.session.data.correctedQualification
  if (req.query.edit === 'yes' && corrected) {
    const byType = schoolsEligibleSubjects[corrected.type]
    Object.assign(req.session.data, {
      newQualificationType: corrected.type
    })
    if (byType) req.session.data[byType.field] = corrected.subject
  }
  res.locals.errors = req.session.addQualificationErrors || []
  res.locals.errorMap = Object.fromEntries(res.locals.errors.map(e => [e.href, e.text]))
  delete req.session.addQualificationErrors
  res.render('schools/data_returned_qualifications_correct', { qualificationTypes: schoolsDegreeOnly, degreeOnly: true })
})

router.post('/schools/data_returned_qualifications_correct', (req, res) => {
  schoolsAddQualification(req, res, {
    page: '/schools/data_returned_qualifications_correct',
    subjectsByType: schoolsDegreeOnly,
    corrected: true
  })
})

// Screener before adding: only chemistry, computing, maths or physics qualifications count
router.get('/schools/data_returned_qualifications_screener', (req, res) => {
  res.locals.screenerError = req.session.screenerError
  delete req.session.screenerError
  res.render('schools/data_returned_qualifications_screener')
})

router.post('/schools/data_returned_qualifications_screener', (req, res) => {
  const answer = req.session.data.qualificationInEligibleSubject
  delete req.session.data.qualificationInEligibleSubject   // ask again each time
  if (answer === 'yes') return res.redirect('/schools/data_returned_qualifications_add_eligible')
  if (answer === 'no') return res.redirect('/schools/data_returned_qualifications_ineligible')
  req.session.screenerError = 'Select yes if the qualification is in chemistry, computing, maths or physics'
  res.redirect('/schools/data_returned_qualifications_screener')
})

// Qualifications you've added: only the ones they added, then Continue (no Yes/No)
router.get('/schools/data_returned_qualifications_added', (req, res, next) => {
  res.locals.addedUpdated = req.session.addedUpdated
  delete req.session.addedUpdated   // show it once only
  next()
})

router.post('/schools/data_returned_qualifications_added', (req, res) => {
  const added = (req.session.data.addedQualifications || []).length
  req.session.data.success = added ? "We've received the details you provided." : ''
  req.session.data.successText = added ? "We'll review them and contact you if we need more information." : ''
  res.redirect('/schools/hmrc')
})

router.get('/schools/data_returned_qualifications_remove/:index', (req, res) => {
  const list = req.session.data.addedQualifications || []
  const index = parseInt(req.params.index, 10)
  if (list[index]) {
    list.splice(index, 1)
    req.session.addedUpdated = 'Qualification removed'
  }
  res.redirect('/schools/data_returned_qualifications_added')
})

router.post('/schools/data_returned_qualifications', (req, res) => {
  
  // 'Are these details correct?' No: add the incorrect or missing qualification
  if (req.session.data.contact == 'no') {
    delete req.session.data.contact   // ask again when they come back to this page
    return res.redirect('data_returned_qualifications_screener')
  }

  // Show the 'received your details' message later in the journey only if they added a qualification
  var added = (req.session.data.addedQualifications || []).length

  if (added) {
    req.session.data.success = "We've received the details you provided."
    req.session.data.successText = "We'll review them and contact you if we need more information."
  } else {
    req.session.data.success = ""
    req.session.data.successText = ''
  }
  
  return res.redirect('hmrc')
  
})

router.post('/schools/confirm-where-you-work-uploaded', (req, res) => {
  
  
    req.session.data.success = "Document uploaded successfully"
    req.session.data.successText = "We'll review your document to confirm where you work."
 
  return res.redirect('accept-payment')
  
})









///////
// FE ROUTES
///////


//prototype magic

router.get('/fe/start', function (req, res) {
  if (req.query.oneLoginJourney) {
    req.session.data.oneLoginJourney = req.query.oneLoginJourney
  }
  return res.render('fe/start')
})

///////
// FE ANSWER LABELS
// Friendly names for each answer, shown on the persona link page (/fe/research-link)
///////

const feAnswerLabels = {
  oneLogin: 'Has a One Login account',
  oneLoginJourney: 'One Login scenario',
  previous: 'Applied between September 2025 and May 2026',
  staff: 'Teaching responsibilities',
  feSearch: 'Employer',
  schoolValid: 'Employer result',
  academic: 'Started teaching FE after September 2022',
  startyear: 'Start year',
  teaching_qualification: 'Teaching qualification',
  contract: 'Contract type',
  hours: 'Hours per week',
  spring: 'Taught the full spring term',
  tlevel: '16 to 19 / T Levels',
  subjects: 'Subjects',
  building_construction_courses: 'Building and construction courses',
  chemistry_courses: 'Chemistry courses',
  computing_courses: 'Computing courses',
  early_years_courses: 'Early years courses',
  engineering_manufacturing_courses: 'Engineering and manufacturing courses',
  maths_courses: 'Maths courses',
  physics_courses: 'Physics courses',
  hours_teaching_eligible_subjects: 'Half of hours on eligible courses',
  hasPerformance: 'Not under formal performance management',
  hmrcJourney: 'HMRC check'
}

// Persona pages have been replaced by the link generator; old links go there
router.get(['/fe/personas', '/fe/personas/:id', '/fe/persona1'], function (req, res) {
  res.redirect('/fe/research-setup')
})

router.post('/fe/one-login', (req, res) => {

  var oneLogin = req.session.data.oneLogin

  if (oneLogin == 'yes') {
    return res.redirect('one-login-start')
  }

  else if (oneLogin == 'no') {
    return res.redirect('responsibilities')
  }

  else{
    return res.redirect('responsibilities')
  }

})


router.post('/fe/previously_claimed', (req, res) => {

  var previous = req.session.data.previous

  if (previous == 'yes') {
    return res.redirect('one-login-start')
  }

  else{
    return res.redirect('check-eligibility-intro')
  }


})


router.post('/fe/one-login-continue-to-service', (req, res) => {

  var oneLoginJourney = req.session.data.oneLoginJourney

  if (oneLoginJourney == 'already') {
    return res.redirect('check_progress_result')
  } else if (oneLoginJourney == 'previous_error') {
    return res.redirect('previous_error')
  } else if (oneLoginJourney == 'previous') {
    return res.redirect('check_previous_application')
  } else if (oneLoginJourney == 'previous_final_year') {
    return res.redirect('check_previous_application_final_year')
  } else{
    return res.redirect('responsibilities')
  }

})


router.post('/fe/fe_search_result', (req, res) => {

  var schoolValid = req.session.data.schoolValid

  if (schoolValid == 'employer valid') {
    return res.redirect('prototype-returning-claimant')
  }

  else{
    return res.redirect('fe_ineligible')
  }


})


router.post('/fe/hmrc', (req, res) => {

  var hmrcJourney = req.session.data.hmrcJourney

  if (hmrcJourney == 'good') {
    return res.redirect('accept-payment')
  }

  else{
    return res.redirect('hmrc_bad')
  }


})


router.post('/fe/confirm-where-you-work-uploaded', (req, res) => {
  
  
    req.session.data.success = "Document uploaded successfully"
    req.session.data.successText = "We'll review your document to confirm where you work."
 
  return res.redirect('accept-payment')
  
})


router.post('/fe/spring-term', (req, res) => {

  var spring = req.session.data.spring

  if (spring == 'yes') {
    return res.redirect('eligibility-criteria')
  }

  else{
    return res.redirect('spring-term-ineligible')
  }


})

router.post('/fe/eligibility-criteria', (req, res) => {

  var hasEligibleWorking = req.session.data.hasEligibleWorking

  if (hasEligibleWorking == 'yes') {
    res.redirect('check-teaching-qualification')
  }else{
    res.redirect('ineligible-teaching-qualification-held')
  }

})

router.post('/fe/staff', (req, res) => {

  //force happy path for now
  return res.redirect('fe_search')

  var staff = req.session.data.staff

  if (staff == 'yes') {
    return res.redirect('fe_search')
  }

  else{
    return res.redirect('ineligible')
  }


})


// ---- Version 2 of the responsibilities + start year questions ----
// Start at /fe/responsibilities to use v2. /fe/staff keeps the original flow (v1).
router.get('/fe/staff', (req, res) => {
  req.session.data.flowVersion = 'v1'
  res.render('fe/staff')
})

router.get('/fe/responsibilities', (req, res) => {
  req.session.data.flowVersion = 'v2'
  res.render('fe/responsibilities')
})

router.post('/fe/responsibilities', (req, res) => {
  if (req.session.data.staff === 'no') {
    return res.redirect('ineligible')
  }
  return res.redirect('prototype-returning-claimant')
})

router.post('/fe/start_year_responsibilities', (req, res) => {
  if (req.session.data.startyear === 'Before September 2022') {
    req.session.data.academic = 'no'
    return res.redirect('ineligible_years')
  }
  req.session.data.academic = 'yes'
  return res.redirect('fe_search')
})

// Prototype only: choose new or returning claimant.
// Live service would know this from the claimant's One Login (linked to their previous claim).
router.post('/fe/prototype-returning-claimant', (req, res) => {
  const data = req.session.data
  if (data.claimantType === 'returning') {
    data.startyear = data.previousStartYear || 'September 2023 to August 2024'
    data.startyearFromPrevious = 'yes'
    data.academic = 'yes'
    return res.redirect(data.flowVersion === 'v2' ? 'fe_search' : 'teaching_qualification')
  }
  data.startyearFromPrevious = 'no'
  return res.redirect(data.flowVersion === 'v2' ? 'start_year_responsibilities' : 'academic_year_old')
})

// Old design of the start year question: one page listing each academic year
router.post('/fe/academic_year_old', (req, res) => {
  if (req.session.data.startyear === 'Before September 2022') {
    req.session.data.academic = 'no'
    return res.redirect('ineligible_years')
  }
  req.session.data.academic = 'yes'
  return res.redirect('teaching_qualification') // directly_employed parked (out of MVP scope)
})

// Spring term direct employment check (added after the start year question)
router.post('/fe/directly_employed', (req, res) => {
  if (req.session.data.directlyEmployed === 'no') {
    return res.redirect('ineligible_directly_employed')
  }
  return res.redirect('teaching_qualification')
})

router.post('/fe/academic_year', (req, res) => {

  var startyear = req.session.data.startyear
  var academic = req.session.data.academic

  if (academic == 'no') {
    return res.redirect('ineligible_years')
  }

  else{
    return res.redirect('teaching_qualification')
  }


})

router.post('/fe/teaching_qualification', (req, res) => {

  var teaching_qualification = req.session.data.teaching_qualification

  if (teaching_qualification == 'no' || teaching_qualification == 'No, and I do not plan to enrol on one in the next 12 months') {
    return res.redirect('ineligible_qualification')
  }

  else{
    return res.redirect('contract')
  }


})

router.post('/fe/contract', (req, res) => {

  var contract = req.session.data.contract

  if (contract == 'Fixed term') {
    // Fixed-term contract page removed (Year 3 proposed changes, item 4):
    // fixed term and variable hours both go straight to the full spring term question
    return res.redirect('contract_variable')
  } else if (contract == 'Variable hours') {
    return res.redirect('contract_variable')
  } else if (contract == 'Permanent') {
    return res.redirect('contract_permanent')
  } else if (contract == 'I do not have a direct contract of employment with Nottingham College') {
    return res.redirect('ineligible_contract')
  }
  else{
   // return res.redirect('ineligible_contract')
   //happy path for now
    return res.redirect('contract_permanent')
  }


})

router.post('/fe/contract_fixedterm', (req, res) => {

  var contract = req.session.data.contract

  if (contract == 'yes') {
    return res.redirect('contract_permanent')
  } 
  else{
    return res.redirect('contract_variable')
  }


})

router.post('/fe/contract_variable', (req, res) => {

  var contract = req.session.data.contract

  if (contract == 'Yes') {
    return res.redirect('contract_permanent')
  } 
  else{
    return res.redirect('ineligible_yet') // ineligible_spring_term parked (DD9: not a priority)
  }


})

router.post('/fe/contract_permanent', (req, res) => {

  //happy path for now
  return res.redirect('contract_tlevel')


  var permanent = req.session.data.permanent

  if (permanent == 'less_than_2_5') {
    return res.redirect('ineligible_25')
  } 
  else{
    return res.redirect('contract_tlevel')
  }

})

router.post('/fe/contract_tlevel', (req, res) => {

  //happy path for now
  return res.redirect('contract_subjects')

  var tlevel = req.session.data.tlevel

  if (tlevel == 'Yes') {
    return res.redirect('contract_subjects')
  } 
  else{
    return res.redirect('ineligible_tlevel')
  }

})

///////
// FE SUBJECT COURSES (dynamic)
// The courses for each subject are kept in app/data/fe-subject-courses.js
///////

const feSubjectCourses = require('./data/fe-subject-courses')

// The subjects the user ticked, in the order they appear on the page
function feSelectedSubjects (data) {
  const chosen = [].concat(data.subjects || [])
  return Object.keys(feSubjectCourses)
    .filter(label => chosen.includes(label))
    .map(label => {
      const config = feSubjectCourses[label]
      const courses = config.courses.map(c => typeof c === 'string' ? { value: c, html: c } : c)
      const answers = [].concat(data[config.field] || [])
      // Plain-text labels of the chosen courses, for check answers
      const answerText = answers.map(a => {
        if (a === 'none') return 'I do not teach any of these courses'
        const course = courses.find(c => c.value === a)
        return course ? course.html.replace(/<[^>]+>/g, '').replace(' (opens in new tab)', '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&') : a
      })
      return Object.assign({ label: label, name: label }, config, { courses, answers, answerText })
    })
}

// Make the selected subjects available to every FE page (used on check answers)
router.use('/fe', function (req, res, next) {
  res.locals.feSelectedSubjects = feSelectedSubjects(req.session.data)
  next()
})

router.post('/fe/contract_subjects', (req, res) => {
  const selected = feSelectedSubjects(req.session.data)

  if (selected.length === 0) {
    return res.redirect('/fe/ineligible_subjects')
  }
  res.redirect('/fe/contract_subjects_courses')
})

// One page showing the courses for every subject the user picked
router.get('/fe/contract_subjects_courses', (req, res) => {
  const selected = feSelectedSubjects(req.session.data)
  if (selected.length === 0) return res.redirect('/fe/contract_subjects')

  res.render('fe/contract_subjects_courses', { subjects: selected })
})

router.post('/fe/contract_subjects_courses', (req, res) => {
  const selected = feSelectedSubjects(req.session.data)

  // Ineligible if they teach none of the courses in every subject they picked
  const teachesNone = selected.every(s => s.answers.length && s.answers.every(a => a === 'none'))
  if (teachesNone) {
    return res.redirect('/fe/ineligible_subjects')
  }

  res.redirect('/fe/contract_subjects_time')
})

// Older one-subject-per-page addresses, kept so saved links still work
router.get('/fe/contract_subjects_courses/:slug', (req, res) => {
  res.redirect('/fe/contract_subjects_courses' + (req.query.returnUrl ? '?returnUrl=' + encodeURIComponent(req.query.returnUrl) : '') + '#' + req.params.slug)
})

// Old physics-only addresses, kept so any saved links still work
router.get('/fe/contract_subjects_physics', (req, res) => res.redirect('/fe/contract_subjects_courses#physics'))
router.get('/fe/contract_subjects_physics_time', (req, res) => res.redirect('/fe/contract_subjects_time'))

///////
// FE PERSONA LINK GENERATOR
// /fe/research-setup  - team member picks answers
// /fe/research-link   - shows the link to send to a participant
// /fe/load            - participant opens the link; answers are loaded and they land on the chosen page
// Setup fields are prefixed with p_ so they don't overwrite the team member's own session answers.
///////

const feResearchStartPages = {
  'start': { href: '/fe/start', text: 'Start page' },
  'check_previous_application': { href: '/fe/check_previous_application', text: 'Check your previous application' },
  'check_previous_answers': { href: '/fe/check_previous_answers', text: 'Check your previous answers' },
  'check_answers': { href: '/fe/check_answers', text: 'Check your answers' }
}

// Turn query values into { key: [values] }, dropping blanks
function feResearchValues (query, prefix) {
  const values = {}
  for (const [key, value] of Object.entries(query || {})) {
    if (prefix && !key.startsWith(prefix)) continue
    const name = prefix ? key.slice(prefix.length) : key
    const list = [].concat(value).filter(v => v !== '' && v !== '_unchecked')
    if (list.length) values[name] = list
  }
  return values
}

router.get('/fe/research-setup', (req, res) => {
  // Prefill from a previous link (Edit these answers)
  const values = feResearchValues(req.query, 'p_')

  res.render('fe/research-setup', {
    values,
    subjectCourses: Object.entries(feSubjectCourses).map(([label, config]) => Object.assign({ label, name: label }, config, {
      courses: config.courses.map(c => typeof c === 'string' ? { value: c, html: c } : c)
    }))
  })
})

router.get('/fe/research-link', (req, res) => {
  const values = feResearchValues(req.query, 'p_')
  delete values.goto // links always open the start page

  // Remove the setup answers the kit auto-stored in the team member's own session
  for (const key of Object.keys(req.session.data)) {
    if (key.startsWith('p_')) delete req.session.data[key]
  }

  // Only keep course answers for subjects that were ticked
  const subjects = values.subjects || []
  for (const [label, config] of Object.entries(feSubjectCourses)) {
    if (!subjects.includes(label)) delete values[config.field]
  }

  const params = new URLSearchParams()
  const editParams = new URLSearchParams()
  for (const [key, list] of Object.entries(values)) {
    list.forEach(v => { params.append(key, v); editParams.append('p_' + key, v) })
  }

  const protocol = req.get('x-forwarded-proto') || req.protocol
  const link = `${protocol}://${req.get('host')}/fe/load?${params}`

  const summary = Object.entries(values)
    .filter(([key]) => key !== 'goto')
    .map(([key, list]) => {
      const subject = Object.values(feSubjectCourses).find(c => c.field === key)
      const text = list.map(v => {
        if (v === 'none') return 'Does not teach any of these courses'
        const course = subject && subject.courses.find(c => (c.value || c) === v)
        return course ? String(course.html || course).replace(/<[^>]+>/g, '').replace(' (opens in new tab)', '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&') : v
      })
      return { key: feAnswerLabels[key] || key, values: text }
    })

  res.render('fe/research-link', {
    link,
    summary,
    startPage: (feResearchStartPages[(values.goto || [])[0]] || feResearchStartPages.start).text,
    editHref: '/fe/research-setup?' + editParams
  })
})

router.get('/fe/load', (req, res) => {
  const values = feResearchValues(req.query)
  const goto = (feResearchStartPages[(values.goto || [])[0]] || feResearchStartPages.start).href
  delete values.goto

  // Fresh session for the participant: single answers as text, checkbox answers as lists
  const data = {}
  const listFields = ['subjects'].concat(Object.values(feSubjectCourses).map(c => c.field))
  for (const [key, list] of Object.entries(values)) {
    data[key] = listFields.includes(key) ? list : list[0]
  }
  req.session.data = data
  res.redirect(goto)
})

router.post('/fe/contract_subjects_time', (req, res) => {

  //happy path for now
  return res.redirect('performance')

  var hours_teaching_eligible_subjects = req.session.data.hours_teaching_eligible_subjects

  if (hours_teaching_eligible_subjects == 'No') {
    return res.redirect('ineligible_subjects_time')
  } 
  else{
    return res.redirect('performance')
  }

})

router.post('/fe/performance', (req, res) => {

  var hasPerformance = req.session.data.hasPerformance

  if (hasPerformance == 'no') {
    return res.redirect('ineligible_performance')
  } 
  else{
    return res.redirect('check_answers')
  }

})

