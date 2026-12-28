let qrMap = {};
let qrDivs = {};
let cachedLinks = {} 

let cachedPaymentLink = ""
let paymentKey = "payment";

function setQRPosition(key, x, y) {
    let element = qrDivs[key];
    if (element) {
        element.position(x, y);
    }
}

function getQRPosition(key) {
    let element = qrDivs[key];
    if (element) {
        return element.position();
    }
    return { x: -1, y: -1}
}

function setQROpacity(key, opacity = 1) {
    let element = qrDivs[key];
    if (element) {
        element.style("opacity", opacity);
    }
}

function getQROpacity(key) {
  let element = qrDivs[key];
  if (!element) return 1;

  // p5.Element wraps a DOM node
  const value = element.elt.style.opacity;

  // If opacity was never set, default to 1
  return value === "" ? 1 : parseFloat(value);
}

function setupSocialQRDivs() {
    let updated = false
    for (const social of SOCIALS.values()) {
        if (!social.enabled) continue;

        let existingElement = qrDivs[social.key];
        if(existingElement) {
            continue;
        }

        let div = createDiv();
        div.class("qr-container");
        div.style("position", "absolute");
        div.style("opacity", "0");
        div.position(0, 0)
        qrMap[social.key].append(div.elt)
        qrDivs[social.key] = div;
        updated = true
    }
    if (updated) {
        initShareCTA();
    }
}

function setupPaymentQRDivs() {
    let updated = false
    for (const payment of PAYMENTS.values()) {
        if (!payment.enabled || !qrMap[payment.key]) continue;

        let existingElement = qrDivs[payment.key];
        if(existingElement) {
            continue;
        }

        let div = createDiv();
        div.class("qr-container");
        div.style("position", "absolute");
        div.style("opacity", "0");
        div.position(0, 0)
        qrMap[payment.key].append(div.elt)
        qrDivs[payment.key] = div;
        updated = true
    }
    if (updated) {
        initPaymentCTA();
    }
}

function generateSocialQRCodes() {

  for (const social of SOCIALS.values()) {
    if (!social.enabled) continue;

      if (cachedLinks[social.key] == social.link) {
          continue;
      }

      cachedLinks[social.key] = social.link;

      if (qrMap[social.key]) {
          qrMap[social.key]._options.data = social.link;
          qrMap[social.key].update();
          continue;
      }

      qrMap[social.key] = new QRCodeStyling({
        margin: 4,
        width: QR_SIZE_SOCIAL,
        height: QR_SIZE_SOCIAL,
        data: social.link,
        image: social.logo,
        dotsOptions: {
          color: "#ffffffff",
          type: "dots",
          roundSize: false
        },
        cornersSquareOptions: {
          type: "extra-rounded"
        },
        cornersDotOptions: {
          type: "dot"
        },
        backgroundOptions: {
          color: "transparent"
        },
        imageOptions: {
          crossOrigin: "anonymous",
          margin: 4
        }
      });
  }

}

function generatePaymentQRCodes() {

  for (const payment of PAYMENTS.values()) {
    if (!payment.enabled) continue;
    if (payment.link == "") continue;

    if (cachedLinks[payment.key] == payment.link) continue;

    if (qrMap[payment.key]) {
        cachedLinks[payment.key] = payment.link;
        qrMap[payment.key]._options.data = payment.link;
        qrMap[payment.key].update();
        continue;
    }

    cachedLinks[payment.key] = payment.link;

    qrMap[payment.key] = new QRCodeStyling({
      margin: 4 ,
      width: QR_SIZE_PAYMENT,
      height: QR_SIZE_PAYMENT,
      data: payment.link,
      image: payment.logo,
      dotsOptions: {
        color: payment.color,
        type: "dots",
        roundSize: false
      },
      cornersSquareOptions: {
        type: "extra-rounded"
      },
      cornersDotOptions: {
        type: "dot"
      },
      backgroundOptions: {
        color: "transparent"
      },
      imageOptions: {
        crossOrigin: "anonymous",
        margin: 0,
        imageSize: 0.6
      }
    });
  }
}
