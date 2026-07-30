// Function that updates the HTML with the weather data returned from the API server
function displayWeatherData(response) {
  // Extract the specific data points from the API response object
  let cityName = response.data.city;
  let temperature = Math.round(response.data.temperature.current);
  let time = response.data.time;
  let humidity = response.data.temperature.humidity;
  let windSpeed = response.data.wind.speed;
  let description = response.data.condition.description;
  let iconUrl = response.data.condition.icon_url;
  console.log(time);
  console.log(humidity);
  console.log(windSpeed);
  console.log(description);
  console.log(iconUrl);
  console.log(JSON.stringify(response.data));
  // 2. We convert it to milliseconds so JavaScript can read it
  let milliseconds = time * 1000;

  // 3. We create a new "Date" object using those milliseconds
  let dateObject = new Date(milliseconds);

  // Now, we can extract human-readable pieces from it!
  let hours = dateObject.getHours();
  let minutes = dateObject.getMinutes();

  // Just like you did in your previous weather app code:
  console.log(`The time is ${hours}:${minutes}`);

  // Grab our HTML elements
  let cityElement = document.querySelector("#current-city");
  let temperatureElement = document.querySelector(".current-temperature-value");
  let humidityElement = document.querySelector("#humidity");
  let windSpeedElement = document.querySelector("#wind-speed");
  let descriptionElement = document.querySelector("#description");
  let iconElement = document.querySelector("#weather-icon");

  // Update the weather icon with the correct image from the API
  iconElement.setAttribute("src", iconUrl);
  iconElement.setAttribute("alt", description);

  // Update the HTML elements on the page with the real data
  cityElement.innerHTML = cityName;
  temperatureElement.innerHTML = temperature;
  humidityElement.innerHTML = humidity + "%";
  descriptionElement.innerHTML = description;
  windSpeedElement.innerHTML = `${windSpeed} km/h`;
}

function displayWikipediaData(response, city) {
  let summary = response.data.extract;
  let backgroundImageUrl = response.data.originalimage.source; // Fallback image if no original image is available
  document.body.style.backgroundImage = `url(${backgroundImageUrl})`;
  let wikipediaElement = document.querySelector("#wikipedia-summary");
  let wikipediaCityElement = document.querySelector("#wikipedia-city");

  wikipediaCityElement.innerHTML = city;
  wikipediaElement.innerHTML = summary;
}

function displayGuardianNewsData(response, city) {
  let articles = response.data.response.results;
  let newsListElement = document.querySelector("#guardian-news-list");
  let guardianCityElement = document.querySelector("#guardian-city");
  newsListElement.innerHTML = ""; // Clear previous results

  guardianCityElement.innerHTML = city;

  articles.slice(0, 3).forEach((article) => {
    let listItem = document.createElement("li");
    let link = document.createElement("a");
    link.href = article.webUrl;
    link.textContent = article.webTitle;
    link.target = "_blank"; // Open in a new tab
    listItem.appendChild(link);
    newsListElement.appendChild(listItem);
  });
}

// Function that makes the API request using Axios
function searchCity(city) {
  // Your SheCodes API credentials (make sure to use your unique key from the lesson!)
  let weatherApiKey = "o44a093bd43a3f62a8tb81a54c5381d0";
  let weatherApiUrl = `https://api.shecodes.io/weather/v1/current?query=${city}&key=${weatherApiKey}&units=metric`;
  let wikipediaApiUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${city}`;
  let guardianNewsApiUrl = `https://content.guardianapis.com/search?q=${city}&api-key=test`;

  // Send a GET request to the API server, then run displayWeatherData when it responds
  axios.get(weatherApiUrl).then(displayWeatherData);
  axios.get(wikipediaApiUrl).then((response) => displayWikipediaData(response, city));
  axios.get(guardianNewsApiUrl).then((response) => displayGuardianNewsData(response, city));
}

// Your original search function, now upgraded to trigger our API call!
function search(event) {
  event.preventDefault();
  let searchInputElement = document.querySelector("#search-input");

  // Call our new searchCity function using whatever the user typed into the input
  searchCity(searchInputElement.value);
}

// Function to format the current date and time (from your starter code)
function formatDate(date) {
  let minutes = date.getMinutes();
  let hours = date.getHours();
  let day = date.getDay();

  if (minutes < 10) {
    minutes = `0${minutes}`;
  }

  if (hours < 10) {
    hours = `0${hours}`;
  }

  let days = [
    "Sunday",
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday",
    "Saturday",
  ];

  let formattedDay = days[day];
  return `${formattedDay} ${hours}:${minutes}`;
}

// 1. Listen for when the user submits the search form
let searchForm = document.querySelector("#search-form");
searchForm.addEventListener("submit", search);

// 2. Display the current date and time on page load
let currentDateELement = document.querySelector("#current-date");
let currentDate = new Date();
currentDateELement.innerHTML = formatDate(currentDate);

// 3. Optional: Trigger a default search on load so the page isn't blank
searchCity("Paris");
