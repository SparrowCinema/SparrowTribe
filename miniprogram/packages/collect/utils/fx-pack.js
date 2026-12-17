/* Lottie 小动画打包入口：主包 utils/fx.js 用 require.async 加载这个文件，一次拿到播放库和内置动画。 */
module.exports = { lottie: require('./lottie.js'), data: require('./fx-data.js') };
